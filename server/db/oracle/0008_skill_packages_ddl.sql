-- 스킬 패키지 배포 (DDL). 규칙은 db/duckdb/0008_skill_packages_ddl.sql 머리말과 같다.
-- SIZE 는 Oracle 예약어라 "SIZE" 로 만든다. 서버 SQL 도 이 칸은 "SIZE" 로 써야 한다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE skill_packages (
            name       VARCHAR2(64) PRIMARY KEY
                       CHECK (REGEXP_LIKE(name, '^[a-z0-9]+(-[a-z0-9]+)*$') AND LENGTH(name) BETWEEN 2 AND 64),
            owner_id   NUMBER(19)   NOT NULL,
            created_at TIMESTAMP    DEFAULT SYS_EXTRACT_UTC(SYSTIMESTAMP) NOT NULL
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE skill_versions (
            name        VARCHAR2(64)        NOT NULL,
            version     VARCHAR2(32)        NOT NULL CHECK (REGEXP_LIKE(version, '^[0-9]+\.[0-9]+\.[0-9]+$')),
            description VARCHAR2(1000 CHAR) NOT NULL,
            sha256      CHAR(64)            NOT NULL,
            "SIZE"      NUMBER(19)          NOT NULL,
            components  VARCHAR2(400)       NOT NULL CHECK (components IS JSON),
            published   NUMBER(1)           DEFAULT 0 NOT NULL CHECK (published IN (0, 1)),
            uploader_id NUMBER(19)          NOT NULL,
            created_at  TIMESTAMP           DEFAULT SYS_EXTRACT_UTC(SYSTIMESTAMP) NOT NULL,
            PRIMARY KEY (name, version)
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
