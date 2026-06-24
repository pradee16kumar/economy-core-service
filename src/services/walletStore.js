async function getOrCreateLockedWallet(client, playerId) {
  await client.query(
    `INSERT INTO wallets (player_id, balance)
     VALUES ($1, 0)
     ON CONFLICT (player_id) DO NOTHING`,
    [playerId]
  );

  const result = await client.query(
    `SELECT balance
     FROM wallets
     WHERE player_id = $1
     FOR UPDATE`,
    [playerId]
  );

  return {
    balance: Number(result.rows[0].balance),
  };
}

async function updateWalletBalance(client, playerId, balance) {
  await client.query(
    `UPDATE wallets
     SET balance = $1, updated_at = NOW()
     WHERE player_id = $2`,
    [balance, playerId]
  );
}

module.exports = {
  getOrCreateLockedWallet,
  updateWalletBalance,
};
