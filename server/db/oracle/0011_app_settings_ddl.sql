-- 관리자 화면에서 바꾸는 서버 설정 (DDL). 규칙은 db/duckdb/0011_app_settings_ddl.sql 머리말과 같다.
-- 값은 주소 같은 영문 글자라 2000자가 VARCHAR2 4000바이트 안에 든다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE app_settings (
            setting_key   VARCHAR2(100 CHAR)  NOT NULL PRIMARY KEY,
            setting_value VARCHAR2(2000 CHAR),
            updated_at    NUMBER(19)          NOT NULL,
            updated_by    NUMBER(19)
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
