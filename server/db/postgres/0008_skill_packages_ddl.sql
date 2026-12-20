-- 스킬 패키지 배포 (DDL). 규칙은 db/duckdb/0008_skill_packages_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS skill_packages (
    name       TEXT      PRIMARY KEY
               CHECK (name ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(name) BETWEEN 2 AND 64),
    owner_id   BIGINT    NOT NULL,                   -- users.id
    created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')
);

CREATE TABLE IF NOT EXISTS skill_versions (
    name        TEXT      NOT NULL,                  -- skill_packages.name
    version     TEXT      NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
    description TEXT      NOT NULL,
    sha256      TEXT      NOT NULL,
    size        BIGINT    NOT NULL,
    components  TEXT      NOT NULL,                  -- JSON {skills, commands, agents, hooks, mcp}
    published   BOOLEAN   NOT NULL DEFAULT false,
    uploader_id BIGINT    NOT NULL,                  -- users.id
    created_at  TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
    PRIMARY KEY (name, version)
);
