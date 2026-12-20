-- 외부 로그인(OIDC) 계정 연결 (DDL). 규칙은 db/duckdb/0009_user_identities_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS user_identities (
    issuer     TEXT      NOT NULL CHECK (char_length(issuer) BETWEEN 1 AND 255),
    subject    TEXT      NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 255),
    user_id    BIGINT    NOT NULL,                   -- users.id
    created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
    PRIMARY KEY (issuer, subject)
);
CREATE INDEX IF NOT EXISTS user_identities_user ON user_identities(user_id);
