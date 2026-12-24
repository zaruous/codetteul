-- GitHub 트렌딩 게시판 (DDL)
--
-- 규칙
--   밖에서 모은 GitHub 일일 트렌딩을 RSS 로 받아 넣는다(설정 github_trending, server/src/github.rs).
--   (trend_date, repo_key) 가 한 줄: 한국 날짜 하루의 저장소 하나. 같은 날 다시 받으면 덮어쓴다.
--   repo_key 는 소문자 owner/name, full_name 은 화면에 보일 원래 대소문자. 주소는 full_name 으로 만든다.
--   rank_no 는 그날 받은 스타 순위(1부터), github_rank 는 GitHub 화면 순서.
--   themes 는 분야 이름의 JSON 배열 문자열. 모든 provider 에서 글자로 둔다(1000자까지, 서버가 자른다).
--   summary(한 줄 요약)·analysis(전문, 마크다운)·analysis_basis 는 AI 가 정리한 한국어 글. 없을 수 있다.
--   fetched_at 은 마지막으로 받은 시각(UTC 초, sessions.expires 와 같은 방식).
--   사내 작업물 랭킹과는 섞지 않는다.

CREATE TABLE IF NOT EXISTS github_trending (
    trend_date     DATE    NOT NULL,
    repo_key       VARCHAR NOT NULL CHECK (length(repo_key) BETWEEN 3 AND 140),
    full_name      VARCHAR NOT NULL,
    rank_no        INTEGER NOT NULL CHECK (rank_no >= 1),
    github_rank    INTEGER,
    description    VARCHAR,
    lang           VARCHAR,
    lang_color     VARCHAR,
    stars          BIGINT  NOT NULL DEFAULT 0,
    forks          BIGINT  NOT NULL DEFAULT 0,
    stars_gained   BIGINT  NOT NULL DEFAULT 0,
    themes         VARCHAR NOT NULL DEFAULT '[]',
    summary        VARCHAR,
    analysis       VARCHAR,
    analysis_basis VARCHAR,
    fetched_at     BIGINT  NOT NULL,
    PRIMARY KEY (trend_date, repo_key)
);
