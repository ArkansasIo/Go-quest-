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
