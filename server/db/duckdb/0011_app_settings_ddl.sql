-- 관리자 화면에서 바꾸는 서버 설정 (DDL)
--
-- 규칙
--   설정 파일(application.yml 등)이 기본값이고, 여기 있는 줄이 그 값을 덮어쓴다. 줄을 지우면 파일 값으로 돌아간다.
--   setting_key 는 설정 파일의 키와 같은 이름이다. 값은 글자로 둔다.
--   지금 쓰는 키: github_trending.enabled (true|false), github_trending.feed_url, github_trending.refresh_minutes
--   feed_url 처럼 비밀값이 들어갈 수 있다. 화면에는 가려서 보여 주고 로그에 찍지 않는다.
--   updated_at 은 UTC 초, updated_by 는 바꾼 관리자(users.id).

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key   VARCHAR NOT NULL PRIMARY KEY CHECK (length(setting_key) BETWEEN 1 AND 100),
    setting_value VARCHAR,
    updated_at    BIGINT  NOT NULL,
    updated_by    BIGINT
);
