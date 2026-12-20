-- 스킬 패키지 배포 (DDL). 규칙은 db/duckdb/0008_skill_packages_ddl.sql 머리말과 같다.
-- 이름 규칙 [a-z0-9]+(-[a-z0-9]+)* 와 버전 규칙 숫자.숫자.숫자 를 LIKE 로 나눠 검사한다.

IF OBJECT_ID('skill_packages', 'U') IS NULL
CREATE TABLE skill_packages (
    name       VARCHAR(64) PRIMARY KEY
               CHECK (LEN(name) BETWEEN 2 AND 64
                      AND name COLLATE Latin1_General_BIN NOT LIKE '%[^a-z0-9-]%'
                      AND name NOT LIKE '-%' AND name NOT LIKE '%-' AND name NOT LIKE '%--%'),
    owner_id   BIGINT      NOT NULL,                 -- users.id
    created_at DATETIME2   NOT NULL DEFAULT SYSUTCDATETIME()
);

IF OBJECT_ID('skill_versions', 'U') IS NULL
CREATE TABLE skill_versions (
    name        VARCHAR(64)    NOT NULL,             -- skill_packages.name
    version     VARCHAR(32)    NOT NULL
                CHECK (version NOT LIKE '%[^0-9.]%'
                       AND LEN(version) - LEN(REPLACE(version, '.', '')) = 2
                       AND version NOT LIKE '.%' AND version NOT LIKE '%.' AND version NOT LIKE '%..%'),
    description NVARCHAR(2000) NOT NULL,
    sha256      CHAR(64)       NOT NULL,
    size        BIGINT         NOT NULL,
    components  NVARCHAR(400)  NOT NULL,             -- JSON {skills, commands, agents, hooks, mcp}
    published   BIT            NOT NULL DEFAULT 0,
    uploader_id BIGINT         NOT NULL,             -- users.id
    created_at  DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    PRIMARY KEY (name, version)
);
GO
