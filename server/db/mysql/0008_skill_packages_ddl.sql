-- 스킬 패키지 배포 (DDL). 규칙은 db/duckdb/0008_skill_packages_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS skill_packages (
    name       VARCHAR(64) PRIMARY KEY
               CHECK (REGEXP_LIKE(name, '^[a-z0-9]+(-[a-z0-9]+)*$', 'c') AND CHAR_LENGTH(name) BETWEEN 2 AND 64),
    owner_id   BIGINT      NOT NULL,                 -- users.id
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE IF NOT EXISTS skill_versions (
    name        VARCHAR(64)   NOT NULL,              -- skill_packages.name
    version     VARCHAR(32)   NOT NULL CHECK (REGEXP_LIKE(version, '^[0-9]+\\.[0-9]+\\.[0-9]+$')),
    description VARCHAR(2000) NOT NULL,
    sha256      CHAR(64)      NOT NULL,
    size        BIGINT        NOT NULL,
    components  JSON          NOT NULL,              -- {skills, commands, agents, hooks, mcp}
    published   BOOLEAN       NOT NULL DEFAULT false,
    uploader_id BIGINT        NOT NULL,              -- users.id
    created_at  DATETIME(6)   NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    PRIMARY KEY (name, version)
) DEFAULT CHARSET = utf8mb4;
