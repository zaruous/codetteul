-- 관리자 화면에서 바꾸는 서버 설정 (DDL). 규칙은 db/duckdb/0011_app_settings_ddl.sql 머리말과 같다.

IF OBJECT_ID('app_settings', 'U') IS NULL
CREATE TABLE app_settings (
    setting_key   NVARCHAR(100)  COLLATE Latin1_General_BIN2 NOT NULL PRIMARY KEY CHECK (LEN(setting_key) >= 1),
    setting_value NVARCHAR(2000),
    updated_at    BIGINT         NOT NULL,
    updated_by    BIGINT
);
GO
