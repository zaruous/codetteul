-- 분류(카테고리) — DDL. 규칙은 db/duckdb/0004_categories_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS types (
    code     TEXT     PRIMARY KEY CHECK (code ~ '^[a-z0-9-]+$'),
    division TEXT     NOT NULL CHECK (division IN ('work', 'nonwork')),
    name     TEXT     NOT NULL,
    sort     SMALLINT NOT NULL,
    active   BOOLEAN  NOT NULL DEFAULT true
);

ALTER TABLE types ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
