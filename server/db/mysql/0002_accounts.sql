-- MySQL 에는 ADD COLUMN IF NOT EXISTS 가 없다. 서버형 DB 는 schema_migrations 표로 파일마다 한 번만 실행한다.
ALTER TABLE users
    ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN active   BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS sessions (
    id      CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    user_id BIGINT   NOT NULL,
    expires BIGINT   NOT NULL                        -- 유닉스 초
) DEFAULT CHARSET = utf8mb4;
