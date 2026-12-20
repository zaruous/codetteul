-- 분류(카테고리) — DDL. 규칙은 db/duckdb/0004_categories_ddl.sql 머리말과 같다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE types (
            code     VARCHAR2(64)      PRIMARY KEY CHECK (REGEXP_LIKE(code, '^[a-z0-9-]+$')),
            division VARCHAR2(10)      NOT NULL CHECK (division IN ('work', 'nonwork')),
            name     VARCHAR2(40 CHAR) NOT NULL,
            sort     NUMBER(5)         NOT NULL,
            active   NUMBER(1)         DEFAULT 1 NOT NULL CHECK (active IN (0, 1))
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
