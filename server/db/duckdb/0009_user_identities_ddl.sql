-- 외부 로그인(OIDC, 예: Spring Authorization Server) 계정 연결 (DDL)
--
-- 규칙
--   (issuer, subject) 는 인증 서버의 사람 하나. 한 번 연결되면 이 행으로만 찾는다.
--   한 코드뜰 계정에 여러 인증 서버 계정을 연결할 수 있다(인증 서버를 옮길 때).
--   OIDC 로만 만든 계정은 users.password_hash 에 '!oauth' 를 넣어 비밀번호 로그인이 되지 않게 한다.
--   관리자가 비밀번호를 정해 주면 두 방법 모두 쓸 수 있다.

CREATE TABLE IF NOT EXISTS user_identities (
    issuer     VARCHAR   NOT NULL CHECK (length(issuer) BETWEEN 1 AND 255),
    subject    VARCHAR   NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
    user_id    BIGINT    NOT NULL,                   -- users.id
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    PRIMARY KEY (issuer, subject)
);
CREATE INDEX IF NOT EXISTS user_identities_user ON user_identities(user_id);
