-- Only verified addresses are stored on accounts.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);

-- Challenges are local to this server connection and expire on restart.
CREATE TEMP TABLE email_codes (
    email VARCHAR PRIMARY KEY,
    purpose VARCHAR NOT NULL,
    code VARCHAR NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at TIMESTAMP NOT NULL DEFAULT current_timestamp
);
