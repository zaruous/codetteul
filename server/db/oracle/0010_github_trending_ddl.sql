-- GitHub 트렌딩 게시판 (DDL). 규칙은 db/duckdb/0010_github_trending_ddl.sql 머리말과 같다.
-- trend_date 는 시각 0시인 DATE. themes 는 1000자(한글 3000바이트)라 VARCHAR2 4000바이트 안에 든다.
BEGIN
    EXECUTE IMMEDIATE q'[
        CREATE TABLE github_trending (
            trend_date     DATE                NOT NULL,
            repo_key       VARCHAR2(140 CHAR)  NOT NULL CHECK (LENGTH(repo_key) >= 3),
            full_name      VARCHAR2(140 CHAR)  NOT NULL,
            rank_no        NUMBER(10)          NOT NULL CHECK (rank_no >= 1),
            github_rank    NUMBER(10),
            description    VARCHAR2(1000 CHAR),
            lang           VARCHAR2(60 CHAR),
            lang_color     VARCHAR2(20 CHAR),
            stars          NUMBER(19)          DEFAULT 0 NOT NULL,
            forks          NUMBER(19)          DEFAULT 0 NOT NULL,
            stars_gained   NUMBER(19)          DEFAULT 0 NOT NULL,
            themes         VARCHAR2(1000 CHAR) DEFAULT '[]' NOT NULL,
            summary        VARCHAR2(300 CHAR),
            analysis       CLOB,
            analysis_basis VARCHAR2(100 CHAR),
            fetched_at     NUMBER(19)          NOT NULL,
            PRIMARY KEY (trend_date, repo_key)
        )]';
EXCEPTION WHEN OTHERS THEN IF SQLCODE != -955 THEN RAISE; END IF;
END;
/
