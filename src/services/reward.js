const { runIdempotentMutation } = require("./idempotency");
const {
  getOrCreateLockedWallet,
  updateWalletBalance,
} = require("./walletStore");

const REWARD_AMOUNT = 100;

async function claimReward(req, { playerId, rewardId, idempotencyKey }) {
  return runIdempotentMutation(req, idempotencyKey, async (client) => {
    const wallet = await getOrCreateLockedWallet(client, playerId);

    const claimResult = await client.query(
      `INSERT INTO claimed_rewards (player_id, reward_id)
       VALUES ($1, $2)
       ON CONFLICT (player_id, reward_id) DO NOTHING
       RETURNING reward_id`,
      [playerId, rewardId]
    );

    if (claimResult.rows.length === 0) {
      const responseBody = {
        error: "REWARD_ALREADY_CLAIMED",
        message: "Reward already claimed by this player",
        playerId,
        rewardId,
        balance: wallet.balance,
      };

      return {
        statusCode: 409,
        body: responseBody,
      };
    }

    const newBalance = wallet.balance + REWARD_AMOUNT;

    await updateWalletBalance(client, playerId, newBalance);

    await client.query(
      `INSERT INTO ledger (player_id, transaction_type, amount, reference)
       VALUES ($1, $2, $3, $4)`,
      [playerId, "REWARD", REWARD_AMOUNT, rewardId]
    );

    const responseBody = {
      playerId,
      rewardId,
      rewardAmount: REWARD_AMOUNT,
      balance: newBalance,
      status: "CLAIMED",
    };

    return {
      statusCode: 200,
      body: responseBody,
    };
  });
}

module.exports = {
  claimReward,
};
