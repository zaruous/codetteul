-- 인증된 주소만 계정에 둔다.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);

-- 인증번호. DuckDB 는 연결 하나라 TEMP 표지만, 서버형 DB 는 연결 풀을 쓰므로 일반 표로 둔다.
-- UNLOGGED: 장애 복구 때 비워져도 되는 값(다시 받으면 된다). 만료된 행은 서버가 지운다.
CREATE UNLOGGED TABLE IF NOT EXISTS email_codes (
    email    TEXT      PRIMARY KEY,
    purpose  TEXT      NOT NULL,
    code     TEXT      NOT NULL,
    attempts INTEGER   NOT NULL DEFAULT 0,
    sent_at  TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')
);
