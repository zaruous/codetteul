-- 비밀번호 찾기 인증번호 발송 기록 (DDL). 규칙은 db/duckdb/0012_password_reset_sends_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS password_reset_sends (
    user_id BIGINT    NOT NULL,                      -- users.id
    sent_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')
);
CREATE INDEX IF NOT EXISTS password_reset_sends_user ON password_reset_sends(user_id, sent_at);
