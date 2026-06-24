const pool = require("../db/pool");
const { runIdempotentMutation } = require("./idempotency");
const { getOrCreateLockedWallet, updateWalletBalance, } = require("./walletStore");

async function getWalletState(playerId) {
  const walletResult = await pool.query(
    "SELECT balance FROM wallets WHERE player_id = $1",
    [playerId]
  );

  const balance =
    walletResult.rows.length > 0
      ? Number(walletResult.rows[0].balance)
      : 0;

  const inventoryResult = await pool.query(
    "SELECT item_id FROM inventory WHERE player_id = $1 ORDER BY id",
    [playerId]
  );

  const rewardsResult = await pool.query(
    "SELECT reward_id FROM claimed_rewards WHERE player_id = $1 ORDER BY id",
    [playerId]
  );

  return {
    balance,
    inventory: inventoryResult.rows.map((item) => item.item_id),
    claimedRewards: rewardsResult.rows.map((reward) => reward.reward_id),
  };
}

async function creditWallet(req, { playerId, amount, reason, idempotencyKey }) {
  return runIdempotentMutation(req, idempotencyKey, async (client) => {
    const wallet = await getOrCreateLockedWallet(client, playerId);
    const newBalance = wallet.balance + amount;

    await updateWalletBalance(client, playerId, newBalance);

    await client.query(
      `INSERT INTO ledger (player_id, transaction_type, amount, reference)
       VALUES ($1, $2, $3, $4)`,
      [playerId, "CREDIT", amount, reason]
    );

    const responseBody = {
      playerId,
      balance: newBalance,
      credited: amount,
      reason,
    };

    return {
      statusCode: 200,
      body: responseBody,
    };
  });
}

async function purchaseItem(req, { playerId, itemId, price, idempotencyKey }) {
  return runIdempotentMutation(req, idempotencyKey, async (client) => {
    const wallet = await getOrCreateLockedWallet(client, playerId);

    if (wallet.balance < price) {
      const responseBody = {
        error: "INSUFFICIENT_FUNDS",
        message: "Not enough balance to purchase item",
        playerId,
        balance: wallet.balance,
        required: price,
      };

      return {
        statusCode: 409,
        body: responseBody,
      };
    }

    const newBalance = wallet.balance - price;

    await updateWalletBalance(client, playerId, newBalance);

    await client.query(
      `INSERT INTO inventory (player_id, item_id)
       VALUES ($1, $2)`,
      [playerId, itemId]
    );

    await client.query(
      `INSERT INTO ledger (player_id, transaction_type, amount, reference)
       VALUES ($1, $2, $3, $4)`,
      [playerId, "PURCHASE", -price, itemId]
    );

    const responseBody = {
      playerId,
      itemId,
      price,
      balance: newBalance,
      status: "PURCHASED",
    };

    return {
      statusCode: 200,
      body: responseBody,
    };
  });
}

module.exports = {
  getWalletState,
  creditWallet,
  purchaseItem,
};
