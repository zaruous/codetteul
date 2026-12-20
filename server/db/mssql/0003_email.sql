-- 인증된 주소만 계정에 둔다.
-- 필터 인덱스는 QUOTED_IDENTIFIER ON 이 필요하다(드라이버는 기본 ON, sqlcmd 는 기본 OFF).
SET QUOTED_IDENTIFIER ON;
IF COL_LENGTH('users', 'email') IS NULL
    ALTER TABLE users ADD email NVARCHAR(254);
GO
-- SQL Server 의 UNIQUE 는 NULL 도 하나만 허용하므로, 값이 있는 행만 묶는 필터 인덱스로 만든다.
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'users_email_unique')
    CREATE UNIQUE INDEX users_email_unique ON users(email) WHERE email IS NOT NULL;

-- 인증번호. DuckDB 는 연결 하나라 TEMP 표지만, 서버형 DB 는 연결 풀을 쓰므로 일반 표로 둔다.
-- 만료된 행은 서버가 지운다.
IF OBJECT_ID('email_codes', 'U') IS NULL
CREATE TABLE email_codes (
    email    NVARCHAR(254) PRIMARY KEY,
    purpose  VARCHAR(40)   NOT NULL,
    code     VARCHAR(10)   NOT NULL,
    attempts INT           NOT NULL DEFAULT 0,
    sent_at  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
