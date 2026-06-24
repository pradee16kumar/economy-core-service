CREATE TABLE wallets (
    id BIGSERIAL PRIMARY KEY,
    player_id VARCHAR(100) UNIQUE NOT NULL,
    balance BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE inventory (
    id BIGSERIAL PRIMARY KEY,
    player_id VARCHAR(100) NOT NULL,
    item_id VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_inventory_player
ON inventory(player_id);

CREATE TABLE claimed_rewards (
    id BIGSERIAL PRIMARY KEY,
    player_id VARCHAR(100) NOT NULL,
    reward_id VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    CONSTRAINT uq_player_reward UNIQUE(player_id, reward_id)
);

CREATE TABLE idempotency_keys (
    id BIGSERIAL PRIMARY KEY,
    idempotency_key VARCHAR(255) UNIQUE NOT NULL,
    request_hash TEXT NOT NULL,
    status_code INT NOT NULL,
    response_body JSONB NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE ledger (
    id BIGSERIAL PRIMARY KEY,
    player_id VARCHAR(100) NOT NULL,
    transaction_type VARCHAR(50) NOT NULL,
    amount BIGINT NOT NULL,
    reference VARCHAR(255),
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_ledger_player
ON ledger(player_id);