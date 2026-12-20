-- 외부 로그인(OIDC) 계정 연결 (DDL). 규칙은 db/duckdb/0009_user_identities_ddl.sql 머리말과 같다.
-- 키 길이: utf8mb4 255자 × 2 = 2040바이트 (InnoDB 한도 3072바이트 안)

CREATE TABLE IF NOT EXISTS user_identities (
    issuer     VARCHAR(255) NOT NULL CHECK (CHAR_LENGTH(issuer) >= 1),
    subject    VARCHAR(255) NOT NULL CHECK (CHAR_LENGTH(subject) >= 1),
    user_id    BIGINT       NOT NULL,                -- users.id
    created_at DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    PRIMARY KEY (issuer, subject),
    KEY user_identities_user (user_id)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_bin;
