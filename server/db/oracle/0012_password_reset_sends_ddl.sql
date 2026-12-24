-- 비밀번호 찾기 인증번호 발송 기록 (DDL). 규칙은 db/duckdb/0012_password_reset_sends_ddl.sql 머리말과 같다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE password_reset_sends (
            user_id NUMBER(19) NOT NULL,
            sent_at TIMESTAMP  DEFAULT SYS_EXTRACT_UTC(SYSTIMESTAMP) NOT NULL
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
BEGIN
    EXECUTE IMMEDIATE 'CREATE INDEX password_reset_sends_user ON password_reset_sends(user_id, sent_at)';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
