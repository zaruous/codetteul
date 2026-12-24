-- GitHub 트렌딩 게시판 (DDL). 규칙은 db/duckdb/0010_github_trending_ddl.sql 머리말과 같다.

CREATE TABLE IF NOT EXISTS github_trending (
    trend_date     DATE    NOT NULL,
    repo_key       TEXT    NOT NULL CHECK (char_length(repo_key) BETWEEN 3 AND 140),
    full_name      TEXT    NOT NULL,
    rank_no        INTEGER NOT NULL CHECK (rank_no >= 1),
    github_rank    INTEGER,
    description    TEXT,
    lang           TEXT,
    lang_color     TEXT,
    stars          BIGINT  NOT NULL DEFAULT 0,
    forks          BIGINT  NOT NULL DEFAULT 0,
    stars_gained   BIGINT  NOT NULL DEFAULT 0,
    themes         TEXT    NOT NULL DEFAULT '[]',
    summary        TEXT,
    analysis       TEXT,
    analysis_basis TEXT,
    fetched_at     BIGINT  NOT NULL,
    PRIMARY KEY (trend_date, repo_key)
);
