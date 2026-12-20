IF COL_LENGTH('users', 'is_admin') IS NULL
    ALTER TABLE users ADD is_admin BIT NOT NULL CONSTRAINT df_users_is_admin DEFAULT 0;
IF COL_LENGTH('users', 'active') IS NULL
    ALTER TABLE users ADD active BIT NOT NULL CONSTRAINT df_users_active DEFAULT 1;

IF OBJECT_ID('sessions', 'U') IS NULL
CREATE TABLE sessions (
    id      VARCHAR(36) PRIMARY KEY DEFAULT LOWER(CONVERT(VARCHAR(36), NEWID())),
    user_id BIGINT      NOT NULL,
    expires BIGINT      NOT NULL                     -- 유닉스 초
);
GO
