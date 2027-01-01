-- 비밀번호 찾기 인증번호 발송 기록 (DDL). 규칙은 db/duckdb/0012_password_reset_sends_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS password_reset_sends (
    user_id BIGINT      NOT NULL,                    -- users.id
    sent_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    KEY password_reset_sends_user (user_id, sent_at)
) DEFAULT CHARSET = utf8mb4;
