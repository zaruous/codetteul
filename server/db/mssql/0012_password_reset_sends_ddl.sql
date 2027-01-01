-- 비밀번호 찾기 인증번호 발송 기록 (DDL). 규칙은 db/duckdb/0012_password_reset_sends_ddl.sql 머리말과 같다.

IF OBJECT_ID('password_reset_sends', 'U') IS NULL
CREATE TABLE password_reset_sends (
    user_id BIGINT    NOT NULL,                      -- users.id
    sent_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'password_reset_sends_user')
CREATE INDEX password_reset_sends_user ON password_reset_sends(user_id, sent_at);
GO
