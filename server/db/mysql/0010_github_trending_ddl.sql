-- GitHub 트렌딩 게시판 (DDL). 규칙은 db/duckdb/0010_github_trending_ddl.sql 머리말과 같다.
-- 키 길이: 날짜 3바이트 + utf8mb4 140자 = 563바이트 (InnoDB 한도 3072바이트 안)

CREATE TABLE IF NOT EXISTS github_trending (
    trend_date     DATE          NOT NULL,
    repo_key       VARCHAR(140)  NOT NULL CHECK (CHAR_LENGTH(repo_key) >= 3),
    full_name      VARCHAR(140)  NOT NULL,
    rank_no        INT           NOT NULL CHECK (rank_no >= 1),
    github_rank    INT,
    description    VARCHAR(1000),
    lang           VARCHAR(60),
    lang_color     VARCHAR(20),
    stars          BIGINT        NOT NULL DEFAULT 0,
    forks          BIGINT        NOT NULL DEFAULT 0,
    stars_gained   BIGINT        NOT NULL DEFAULT 0,
    themes         VARCHAR(1000) NOT NULL DEFAULT '[]',
    summary        VARCHAR(300),
    analysis       MEDIUMTEXT,
    analysis_basis VARCHAR(100),
    fetched_at     BIGINT        NOT NULL,
    PRIMARY KEY (trend_date, repo_key)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_bin;
