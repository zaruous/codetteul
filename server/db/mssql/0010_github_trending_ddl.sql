-- GitHub 트렌딩 게시판 (DDL). 규칙은 db/duckdb/0010_github_trending_ddl.sql 머리말과 같다.

IF OBJECT_ID('github_trending', 'U') IS NULL
CREATE TABLE github_trending (
    trend_date     DATE           NOT NULL,
    repo_key       NVARCHAR(140)  COLLATE Latin1_General_BIN2 NOT NULL CHECK (LEN(repo_key) >= 3),
    full_name      NVARCHAR(140)  NOT NULL,
    rank_no        INT            NOT NULL CHECK (rank_no >= 1),
    github_rank    INT,
    description    NVARCHAR(1000),
    lang           NVARCHAR(60),
    lang_color     NVARCHAR(20),
    stars          BIGINT         NOT NULL DEFAULT 0,
    forks          BIGINT         NOT NULL DEFAULT 0,
    stars_gained   BIGINT         NOT NULL DEFAULT 0,
    themes         NVARCHAR(1000) NOT NULL DEFAULT '[]',
    summary        NVARCHAR(300),
    analysis       NVARCHAR(MAX),
    analysis_basis NVARCHAR(100),
    fetched_at     BIGINT         NOT NULL,
    PRIMARY KEY (trend_date, repo_key)
);
GO
