-- 인증된 주소만 계정에 둔다. Oracle 의 UNIQUE 인덱스는 NULL 행을 넣지 않으므로 여러 계정이 비어 있어도 된다.
BEGIN
    EXECUTE IMMEDIATE 'ALTER TABLE users ADD (email VARCHAR2(254))';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -1430 THEN RAISE; END IF;
END;
/
BEGIN
    EXECUTE IMMEDIATE 'CREATE UNIQUE INDEX users_email_unique ON users(email)';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
-- 인증번호. DuckDB 는 연결 하나라 TEMP 표지만, 서버형 DB 는 연결 풀을 쓰므로 일반 표로 둔다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE email_codes (
            email    VARCHAR2(254) PRIMARY KEY,
            purpose  VARCHAR2(40)  NOT NULL,
            code     VARCHAR2(10)  NOT NULL,
            attempts NUMBER(5)     DEFAULT 0 NOT NULL,
            sent_at  TIMESTAMP     DEFAULT SYS_EXTRACT_UTC(SYSTIMESTAMP) NOT NULL
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
