-- 분류(카테고리) — DDL. 규칙은 db/duckdb/0004_categories_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS types (
    code     VARCHAR(64) PRIMARY KEY CHECK (REGEXP_LIKE(code, '^[a-z0-9-]+$', 'c')),
    division VARCHAR(10) NOT NULL CHECK (division IN ('work', 'nonwork')),
    name     VARCHAR(40) NOT NULL,
    sort     SMALLINT    NOT NULL,
    active   BOOLEAN     NOT NULL DEFAULT true
) DEFAULT CHARSET = utf8mb4;
