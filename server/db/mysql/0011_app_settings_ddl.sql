-- 관리자 화면에서 바꾸는 서버 설정 (DDL). 규칙은 db/duckdb/0011_app_settings_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key   VARCHAR(100)  NOT NULL PRIMARY KEY CHECK (CHAR_LENGTH(setting_key) >= 1),
    setting_value VARCHAR(2000),
    updated_at    BIGINT        NOT NULL,
    updated_by    BIGINT
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_bin;
