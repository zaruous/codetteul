-- 외부 로그인(OIDC) 계정 연결 (DDL). 규칙은 db/duckdb/0009_user_identities_ddl.sql 머리말과 같다.
-- Oracle 은 빈 문자열이 NULL 이라 NOT NULL 로 빈 값도 막힌다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE user_identities (
            issuer     VARCHAR2(255 CHAR) NOT NULL,
            subject    VARCHAR2(255 CHAR) NOT NULL,
            user_id    NUMBER(19)         NOT NULL,
            created_at TIMESTAMP          DEFAULT SYS_EXTRACT_UTC(SYSTIMESTAMP) NOT NULL,
            PRIMARY KEY (issuer, subject)
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
BEGIN
    EXECUTE IMMEDIATE 'CREATE INDEX user_identities_user ON user_identities(user_id)';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
