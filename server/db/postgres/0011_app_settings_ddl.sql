-- 관리자 화면에서 바꾸는 서버 설정 (DDL). 규칙은 db/duckdb/0011_app_settings_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key   TEXT   NOT NULL PRIMARY KEY CHECK (char_length(setting_key) BETWEEN 1 AND 100),
    setting_value TEXT,
    updated_at    BIGINT NOT NULL,
    updated_by    BIGINT
);
