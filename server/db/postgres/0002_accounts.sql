ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS sessions (
    id      TEXT   PRIMARY KEY DEFAULT gen_random_uuid()::text,   -- PostgreSQL 13+
    user_id BIGINT NOT NULL,
    expires BIGINT NOT NULL                                       -- 유닉스 초
);
