-- 스킬 패키지 배포 (DDL)
-- 코드뜰이 사내 Claude Code 설치 목록(marketplace) 역할을 한다.
--   설치 목록: GET /plugins/marketplace.json (로그인 없이, 사내망 전제)
--   설치 명령: claude plugin install <name> --marketplace <public_url>/plugins/marketplace.json
--
-- 규칙
--   name     설치 이름. 처음 올린 사람이 주인이고, 다른 사람은 같은 이름으로 올릴 수 없다.
--   version  1.2.3 형식. 새로 게시하는 버전은 게시한 버전보다 높아야 한다.
--   게시 전(published = false) 버전은 같은 버전으로 다시 올리면 덮어쓴다.
--   게시한 버전의 ZIP 은 바꿀 수 없다(설치 목록에 sha256 이 들어가고 Claude Code 가 검사한다).
--   ZIP 파일은 <plugins.dir>/<name>/<version>.zip 에 둔다.

CREATE TABLE IF NOT EXISTS skill_packages (
    name       VARCHAR   PRIMARY KEY
               CHECK (regexp_full_match(name, '[a-z0-9]+(-[a-z0-9]+)*') AND length(name) BETWEEN 2 AND 64),
    owner_id   BIGINT    NOT NULL,                   -- users.id
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp
);

CREATE TABLE IF NOT EXISTS skill_versions (
    name        VARCHAR   NOT NULL,                  -- skill_packages.name
    version     VARCHAR   NOT NULL CHECK (regexp_full_match(version, '[0-9]+\.[0-9]+\.[0-9]+')),
    description VARCHAR   NOT NULL,
    sha256      VARCHAR   NOT NULL,
    size        BIGINT    NOT NULL,
    components  VARCHAR   NOT NULL,                  -- JSON {skills, commands, agents, hooks, mcp}
    published   BOOLEAN   NOT NULL DEFAULT false,
    uploader_id BIGINT    NOT NULL,                  -- users.id
    created_at  TIMESTAMP NOT NULL DEFAULT current_timestamp,
    PRIMARY KEY (name, version)
);
