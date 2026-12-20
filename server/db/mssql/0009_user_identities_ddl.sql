-- 외부 로그인(OIDC) 계정 연결 (DDL). 규칙은 db/duckdb/0009_user_identities_ddl.sql 머리말과 같다.
-- subject 는 대소문자를 구분해야 하므로 _BIN 정렬로 만든다.

IF OBJECT_ID('user_identities', 'U') IS NULL
CREATE TABLE user_identities (
    issuer     NVARCHAR(255) COLLATE Latin1_General_BIN2 NOT NULL CHECK (LEN(issuer) >= 1),
    subject    NVARCHAR(255) COLLATE Latin1_General_BIN2 NOT NULL CHECK (LEN(subject) >= 1),
    user_id    BIGINT        NOT NULL,               -- users.id
    created_at DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    PRIMARY KEY (issuer, subject)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'user_identities_user')
CREATE INDEX user_identities_user ON user_identities(user_id);
GO
