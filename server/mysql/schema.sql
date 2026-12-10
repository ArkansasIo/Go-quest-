CREATE TABLE IF NOT EXISTS accounts (
    id CHAR(36) NOT NULL PRIMARY KEY,
    username VARCHAR(16) NOT NULL,
    username_norm VARCHAR(16) NOT NULL,
    password_salt BINARY(16) NOT NULL,
    password_hash BINARY(64) NOT NULL,
    created_at BIGINT UNSIGNED NOT NULL,
    UNIQUE KEY accounts_username_norm (username_norm)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash BINARY(32) NOT NULL PRIMARY KEY,
    account_id CHAR(36) NOT NULL,
    expires_at BIGINT UNSIGNED NOT NULL,
    KEY sessions_account (account_id),
    KEY sessions_expiry (expires_at),
    CONSTRAINT sessions_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cloud_saves (
    account_id CHAR(36) NOT NULL,
    slot TINYINT UNSIGNED NOT NULL,
    saved_at BIGINT UNSIGNED NOT NULL,
    character_name VARCHAR(12) NOT NULL,
    character_level SMALLINT UNSIGNED NOT NULL,
    character_class VARCHAR(16) NOT NULL,
    payload JSON NOT NULL,
    PRIMARY KEY (account_id, slot),
    CONSTRAINT cloud_saves_slot CHECK (slot BETWEEN 0 AND 2),
    CONSTRAINT cloud_saves_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS season_claims (
    account_id CHAR(36) NOT NULL,
    claim_key VARCHAR(96) NOT NULL,
    claimed_at BIGINT UNSIGNED NOT NULL,
    season_key VARCHAR(32) NULL,
    reward JSON NULL,
    PRIMARY KEY (account_id, claim_key),
    CONSTRAINT season_claims_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS season_scores (
    season_key VARCHAR(32) NOT NULL,
    account_id CHAR(36) NOT NULL,
    display_name VARCHAR(16) NOT NULL,
    scores JSON NOT NULL,
    scored_at JSON NOT NULL,
    PRIMARY KEY (season_key, account_id),
    CONSTRAINT season_scores_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS season_hidden (
    account_id CHAR(36) NOT NULL PRIMARY KEY,
    CONSTRAINT season_hidden_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- The server's own copy of an account's season progress (server/season.cjs recordProgress).
CREATE TABLE IF NOT EXISTS season_progress (
    season_key VARCHAR(32) NOT NULL,
    account_id CHAR(36) NOT NULL,
    data JSON NOT NULL,
    updated_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (season_key, account_id),
    CONSTRAINT season_progress_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- The last accepted cloud save of each hero, for the level-gain limit (server/authority.cjs).
CREATE TABLE IF NOT EXISTS hero_progress (
    account_id CHAR(36) NOT NULL,
    hero_id VARCHAR(64) NOT NULL,
    hero_level SMALLINT UNSIGNED NOT NULL,
    hero_exp DOUBLE NOT NULL,
    updated_at BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (account_id, hero_id),
    CONSTRAINT hero_progress_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Durable server-authoritative player state used by live world processes.
CREATE TABLE IF NOT EXISTS world_player_state (
    account_id CHAR(36) NOT NULL PRIMARY KEY,
    state_json JSON NOT NULL,
    updated_at BIGINT UNSIGNED NOT NULL,
    CONSTRAINT world_player_state_account_fk FOREIGN KEY (account_id)
        REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB;
