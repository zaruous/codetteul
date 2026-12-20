-- 분류(카테고리) — DDL. 규칙은 db/duckdb/0004_categories_ddl.sql 머리말과 같다.

IF OBJECT_ID('types', 'U') IS NULL
CREATE TABLE types (
    code     VARCHAR(64)  PRIMARY KEY
             CHECK (LEN(code) >= 1 AND code COLLATE Latin1_General_BIN NOT LIKE '%[^a-z0-9-]%'),
    division VARCHAR(10)  NOT NULL CHECK (division IN ('work', 'nonwork')),
    name     NVARCHAR(40) NOT NULL,
    sort     SMALLINT     NOT NULL,
    active   BIT          NOT NULL DEFAULT 1
);
GO
