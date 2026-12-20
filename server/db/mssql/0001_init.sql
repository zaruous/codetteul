-- =====================================================================
-- 코드뜰(codetteul) 스키마 — SQL Server 2019+ / Azure SQL
-- db/duckdb/0001_init.sql 과 같은 표·뷰·함수를 T-SQL 로 옮긴 것.
-- 표를 바꿀 때는 모든 provider 폴더를 함께 바꾼다(docs/04.운영/01_DB_provider.md).
--
-- 문장 묶음은 GO 줄로 나눈다(sqlcmd, SSMS 와 같은 규칙). 스키마는 dbo 를 쓴다.
-- 한글은 NVARCHAR 에 넣고, 문자열 상수는 N'...' 로 쓴다.
-- T-SQL 에는 정규식이 없어 CHECK 는 LIKE 와 이진 정렬(대소문자 구분)로 같은 규칙을 만든다.
-- 시각은 UTC(DATETIME2, SYSUTCDATETIME()), 날짜 칸은 한국 날짜를 서버가 넣는다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 사용자 / 분류
-- ---------------------------------------------------------------------

CREATE TABLE users (
    id            BIGINT        IDENTITY(1,1) PRIMARY KEY,
    login_id      NVARCHAR(40)  NOT NULL UNIQUE
                  CHECK (LEN(login_id) BETWEEN 3 AND 40
                         AND login_id COLLATE Latin1_General_BIN NOT LIKE '%[^a-z0-9._-]%'),
    display_name  NVARCHAR(40)  NOT NULL CHECK (LEN(display_name) BETWEEN 1 AND 40),
    team          NVARCHAR(80)  NOT NULL DEFAULT N'',
    password_hash NVARCHAR(255) NOT NULL,              -- argon2id
    created_at    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);

-- 분류(유형) 표와 기본 분류는 0004_categories_ddl.sql, 0005_categories_dml.sql 에서 만든다.

-- ---------------------------------------------------------------------
-- 파일(캡처 이미지, ZIP)
-- ---------------------------------------------------------------------

CREATE TABLE files (
    id          UNIQUEIDENTIFIER PRIMARY KEY,
    owner_id    BIGINT         NOT NULL,             -- users.id
    kind        VARCHAR(10)    NOT NULL CHECK (kind IN ('image', 'zip')),
    orig_name   NVARCHAR(255)  NOT NULL,
    stored_path NVARCHAR(400)  NOT NULL,
    mime        VARCHAR(100)   NOT NULL,
    size_bytes  BIGINT         NOT NULL CHECK (size_bytes >= 0),
    created_at  DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME()
);

-- ---------------------------------------------------------------------
-- 아이디어
-- ---------------------------------------------------------------------

CREATE TABLE ideas (
    id         BIGINT        IDENTITY(1,1) PRIMARY KEY,
    author_id  BIGINT        NOT NULL,               -- users.id
    title      NVARCHAR(100) NOT NULL CHECK (LEN(title) BETWEEN 5 AND 100),
    body_md    NVARCHAR(MAX) NOT NULL,
    division   VARCHAR(10)   CHECK (division IN ('work', 'nonwork')),   -- NULL = 상관없음
    created_at DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    deleted_at DATETIME2
);

CREATE TABLE idea_empathies (
    idea_id    BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    PRIMARY KEY (idea_id, user_id)
);

CREATE TABLE idea_builders (
    idea_id    BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    PRIMARY KEY (idea_id, user_id)
);

-- ---------------------------------------------------------------------
-- 작업물
-- ---------------------------------------------------------------------

CREATE TABLE works (
    id           BIGINT           IDENTITY(1,1) PRIMARY KEY,
    author_id    BIGINT           NOT NULL,
    title        NVARCHAR(120)    NOT NULL CHECK (LEN(title) BETWEEN 10 AND 120),
    body_md      NVARCHAR(MAX)    NOT NULL,
    division     VARCHAR(10)      NOT NULL CHECK (division IN ('work', 'nonwork')),
    primary_type VARCHAR(64)      NOT NULL,          -- types.code
    ai_badge     VARCHAR(20)      NOT NULL CHECK (ai_badge IN ('ai_generated', 'ai_assisted', 'handmade')),
    ai_tools     NVARCHAR(MAX)    NOT NULL DEFAULT N'[]' CHECK (ISJSON(ai_tools) = 1),   -- JSON 배열
    prompts      NVARCHAR(MAX)    NOT NULL DEFAULT N'',
    gitlab_url   NVARCHAR(2000)   CHECK (gitlab_url IS NULL OR gitlab_url LIKE 'http://%' OR gitlab_url LIKE 'https://%'),
    zip_file_id  UNIQUEIDENTIFIER,                   -- files.id
    idea_id      BIGINT,                             -- ideas.id
    created_at   DATETIME2        NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at   DATETIME2        NOT NULL DEFAULT SYSUTCDATETIME(),
    deleted_at   DATETIME2,
    CHECK (gitlab_url IS NOT NULL OR zip_file_id IS NOT NULL)
);

CREATE TABLE work_types (
    work_id   BIGINT      NOT NULL,
    type_code VARCHAR(64) NOT NULL,
    PRIMARY KEY (work_id, type_code)
);

CREATE TABLE work_images (
    work_id BIGINT           NOT NULL,
    file_id UNIQUEIDENTIFIER NOT NULL,
    sort    SMALLINT         NOT NULL,
    PRIMARY KEY (work_id, file_id),
    UNIQUE (work_id, sort)
);

-- ---------------------------------------------------------------------
-- 반응: 조회 / 별점 / 댓글
-- ---------------------------------------------------------------------

CREATE TABLE work_views (
    work_id   BIGINT NOT NULL,
    user_id   BIGINT NOT NULL,
    view_date DATE   NOT NULL,
    PRIMARY KEY (work_id, user_id, view_date)
);

CREATE TABLE ratings (
    work_id    BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    score      TINYINT   NOT NULL CHECK (score BETWEEN 1 AND 5),
    rated_date DATE      NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    PRIMARY KEY (work_id, user_id)
);

CREATE TABLE comments (
    id         BIGINT         IDENTITY(1,1) PRIMARY KEY,
    work_id    BIGINT,
    idea_id    BIGINT,
    author_id  BIGINT         NOT NULL,
    body       NVARCHAR(3000) NOT NULL CHECK (LEN(body) BETWEEN 1 AND 3000),
    created_at DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    deleted_at DATETIME2,
    CHECK ((work_id IS NULL AND idea_id IS NOT NULL) OR (work_id IS NOT NULL AND idea_id IS NULL))
);

CREATE TABLE drafts (
    id         UNIQUEIDENTIFIER PRIMARY KEY,
    author_id  BIGINT        NOT NULL,
    kind       VARCHAR(10)   NOT NULL CHECK (kind IN ('work', 'idea')),
    title      NVARCHAR(200) NOT NULL DEFAULT N'',
    payload    NVARCHAR(MAX) NOT NULL,               -- JSON 문자열
    updated_at DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
);
GO

-- ---------------------------------------------------------------------
-- 편의 뷰
-- ---------------------------------------------------------------------

CREATE VIEW work_totals AS
SELECT w.id AS work_id,
       coalesce(v.views, 0)         AS view_count,
       coalesce(r.rating_count, 0)  AS rating_count,
       coalesce(r.rating_sum, 0)    AS rating_sum,
       coalesce(c.comment_count, 0) AS comment_count
  FROM works w
  LEFT JOIN (SELECT work_id, count_big(*) AS views FROM work_views GROUP BY work_id) v ON v.work_id = w.id
  LEFT JOIN (SELECT work_id, count_big(*) AS rating_count, sum(CAST(score AS BIGINT)) AS rating_sum FROM ratings GROUP BY work_id) r ON r.work_id = w.id
  LEFT JOIN (SELECT work_id, count_big(*) AS comment_count FROM comments
              WHERE work_id IS NOT NULL AND deleted_at IS NULL GROUP BY work_id) c ON c.work_id = w.id;
GO

CREATE VIEW idea_totals AS
SELECT i.id AS idea_id,
       (SELECT count_big(*) FROM idea_empathies e WHERE e.idea_id = i.id) AS empathy_count,
       (SELECT count_big(*) FROM idea_builders b WHERE b.idea_id = i.id)  AS builder_count,
       (SELECT min(w.id) FROM works w WHERE w.idea_id = i.id AND w.deleted_at IS NULL) AS done_work_id
  FROM ideas i;
GO

-- =====================================================================
-- 랭킹: 규칙은 db/duckdb/0001_init.sql 머리말과 같다.
-- 사용 예: SELECT * FROM dbo.ranking('week', '2026-12-19', 'all') ORDER BY [rank];
-- ISO 주(월요일 시작)는 1900-01-01(월요일)부터 센 날 수로 구해 DATEFIRST 설정과 상관없게 한다.
-- =====================================================================

CREATE FUNCTION dbo.period_start(@kind VARCHAR(5), @d DATE) RETURNS DATE AS
BEGIN
    RETURN CASE @kind
        WHEN 'day'   THEN @d
        WHEN 'week'  THEN DATEADD(day, -(DATEDIFF(day, '19000101', @d) % 7), @d)
        WHEN 'month' THEN DATEFROMPARTS(YEAR(@d), MONTH(@d), 1)
        WHEN 'year'  THEN DATEFROMPARTS(YEAR(@d), 1, 1)
    END;
END;
GO

CREATE FUNCTION dbo.period_end(@kind VARCHAR(5), @d DATE) RETURNS DATE AS
BEGIN
    RETURN CASE @kind
        WHEN 'day'   THEN DATEADD(day,   1, dbo.period_start(@kind, @d))
        WHEN 'week'  THEN DATEADD(day,   7, dbo.period_start(@kind, @d))
        WHEN 'month' THEN DATEADD(month, 1, dbo.period_start(@kind, @d))
        WHEN 'year'  THEN DATEADD(year,  1, dbo.period_start(@kind, @d))
    END;
END;
GO

CREATE FUNCTION dbo.prev_period_start(@kind VARCHAR(5), @d DATE) RETURNS DATE AS
BEGIN
    RETURN dbo.period_start(@kind, DATEADD(day, -1, dbo.period_start(@kind, @d)));
END;
GO

CREATE FUNCTION dbo.period_rank(@s DATE, @e DATE, @scope NVARCHAR(80)) RETURNS TABLE AS RETURN
WITH v AS (
    SELECT work_id, count_big(*) AS views
      FROM work_views WHERE view_date >= @s AND view_date < @e GROUP BY work_id
), r AS (
    SELECT work_id, count_big(*) AS rating_count, sum(CAST(score AS BIGINT)) AS rating_sum
      FROM ratings WHERE rated_date >= @s AND rated_date < @e GROUP BY work_id
), a AS (
    SELECT w.id AS work_id, w.created_at,
           coalesce(v.views, 0)        AS views,
           coalesce(r.rating_count, 0) AS rating_count,
           coalesce(r.rating_sum, 0)   AS rating_sum,
           coalesce(v.views, 0) * 1 + coalesce(r.rating_sum, 0) * 2 AS score
      FROM works w
      LEFT JOIN v ON v.work_id = w.id
      LEFT JOIN r ON r.work_id = w.id
     WHERE w.deleted_at IS NULL
       AND (v.work_id IS NOT NULL OR r.work_id IS NOT NULL)
       AND (@scope = 'all' OR w.division = @scope OR 'type:' + w.primary_type = @scope)
)
SELECT work_id, views, rating_count, rating_sum, score,
       ROW_NUMBER() OVER (ORDER BY score DESC, views DESC, created_at, work_id) AS [rank]
  FROM a;
GO

CREATE FUNCTION dbo.ranking(@kind VARCHAR(5), @d DATE, @scope NVARCHAR(80)) RETURNS TABLE AS RETURN
SELECT @kind AS period,
       dbo.period_start(@kind, @d) AS period_start,
       cur.[rank], cur.work_id, cur.views, cur.rating_count, cur.rating_sum, cur.score,
       prev.[rank] AS prev_rank,
       CASE WHEN prev.[rank] IS NULL THEN NULL ELSE prev.[rank] - cur.[rank] END AS delta   -- 양수 = 상승
  FROM dbo.period_rank(dbo.period_start(@kind, @d), dbo.period_end(@kind, @d), @scope) cur
  LEFT JOIN dbo.period_rank(dbo.prev_period_start(@kind, @d), dbo.period_start(@kind, @d), @scope) prev
         ON prev.work_id = cur.work_id;
GO

-- 급상승: 등록 7일 지난 작업물 중 기준일 조회수가 직전 7일 평균보다 30% 이상 늘고 10회 이상
CREATE FUNCTION dbo.rising(@d DATE, @scope NVARCHAR(80)) RETURNS TABLE AS RETURN
WITH t AS (
    SELECT w.id AS work_id,
           sum(CASE WHEN wv.view_date = @d THEN 1 ELSE 0 END) AS today,
           CAST(sum(CASE WHEN wv.view_date < @d THEN 1 ELSE 0 END) AS FLOAT) / 7 AS usual
      FROM works w
      JOIN work_views wv ON wv.work_id = w.id
                        AND wv.view_date >= DATEADD(day, -7, @d) AND wv.view_date <= @d
     WHERE w.deleted_at IS NULL
       AND CAST(w.created_at AS DATE) <= DATEADD(day, -7, @d)
       AND (@scope = 'all' OR w.division = @scope OR 'type:' + w.primary_type = @scope)
     GROUP BY w.id
)
SELECT work_id, today, usual, (today - usual) / usual AS growth
  FROM t
 WHERE today >= 10 AND usual > 0 AND (today - usual) / usual >= 0.3;
GO
