-- 인증된 주소만 계정에 둔다. MySQL 의 UNIQUE 는 NULL 을 여러 개 허용한다.
ALTER TABLE users ADD COLUMN email VARCHAR(254);
CREATE UNIQUE INDEX users_email_unique ON users(email);

-- 인증번호. DuckDB 는 연결 하나라 TEMP 표지만, 서버형 DB 는 연결 풀을 쓰므로 일반 표로 둔다.
CREATE TABLE IF NOT EXISTS email_codes (
    email    VARCHAR(254) PRIMARY KEY,
    purpose  VARCHAR(40)  NOT NULL,
    code     VARCHAR(10)  NOT NULL,
    attempts INT          NOT NULL DEFAULT 0,
    sent_at  DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) DEFAULT CHARSET = utf8mb4;
