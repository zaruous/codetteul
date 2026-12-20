-- =====================================================================
-- 코드뜰(codetteul) 스키마 — MySQL 8.0.16+ (MariaDB 10.6+ 도 대부분 동작, 검증은 MySQL 기준)
-- db/duckdb/0001_init.sql 과 같은 표·뷰·함수를 MySQL 문법으로 옮긴 것.
-- 표를 바꿀 때는 모든 provider 폴더를 함께 바꾼다(docs/04.운영/01_DB_provider.md).
--
-- 문자셋은 utf8mb4, 엔진은 InnoDB. CHECK 는 8.0.16 부터 실제로 검사한다.
-- 함수·프로시저는 DELIMITER // 로 감싼다(mysql 클라이언트와 같은 규칙).
-- 표를 돌려주는 함수가 없어 랭킹은 프로시저로 만든다: CALL ranking('week', '2026-12-19', 'all');
-- RANK 는 예약어라 결과 칸 이름을 `rank` 로 감싼다.
-- 시각은 UTC(DATETIME(6), UTC_TIMESTAMP(6)), 날짜 칸은 한국 날짜를 서버가 넣는다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 사용자 / 분류
-- ---------------------------------------------------------------------

CREATE TABLE users (
    id            BIGINT       AUTO_INCREMENT PRIMARY KEY,
    login_id      VARCHAR(40)  NOT NULL UNIQUE CHECK (REGEXP_LIKE(login_id, '^[a-z0-9._-]{3,40}$', 'c')),
    display_name  VARCHAR(40)  NOT NULL CHECK (CHAR_LENGTH(display_name) BETWEEN 1 AND 40),
    team          VARCHAR(80)  NOT NULL DEFAULT '',
    password_hash VARCHAR(255) NOT NULL,             -- argon2id
    created_at    DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) DEFAULT CHARSET = utf8mb4;

-- 분류(유형) 표와 기본 분류는 0004_categories_ddl.sql, 0005_categories_dml.sql 에서 만든다.

-- ---------------------------------------------------------------------
-- 파일(캡처 이미지, ZIP)
-- ---------------------------------------------------------------------

CREATE TABLE files (
    id          CHAR(36)     PRIMARY KEY,            -- UUID 문자열
    owner_id    BIGINT       NOT NULL,               -- users.id
    kind        VARCHAR(10)  NOT NULL CHECK (kind IN ('image', 'zip')),
    orig_name   VARCHAR(255) NOT NULL,
    stored_path VARCHAR(400) NOT NULL,
    mime        VARCHAR(100) NOT NULL,
    size_bytes  BIGINT       NOT NULL CHECK (size_bytes >= 0),
    created_at  DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) DEFAULT CHARSET = utf8mb4;

-- ---------------------------------------------------------------------
-- 아이디어
-- ---------------------------------------------------------------------

CREATE TABLE ideas (
    id         BIGINT       AUTO_INCREMENT PRIMARY KEY,
    author_id  BIGINT       NOT NULL,                -- users.id
    title      VARCHAR(100) NOT NULL CHECK (CHAR_LENGTH(title) BETWEEN 5 AND 100),
    body_md    MEDIUMTEXT   NOT NULL,
    division   VARCHAR(10)  CHECK (division IN ('work', 'nonwork')),   -- NULL = 상관없음
    created_at DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    deleted_at DATETIME(6)
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE idea_empathies (
    idea_id    BIGINT      NOT NULL,
    user_id    BIGINT      NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    PRIMARY KEY (idea_id, user_id)
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE idea_builders (
    idea_id    BIGINT      NOT NULL,
    user_id    BIGINT      NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    PRIMARY KEY (idea_id, user_id)
) DEFAULT CHARSET = utf8mb4;

-- ---------------------------------------------------------------------
-- 작업물
-- ---------------------------------------------------------------------

CREATE TABLE works (
    id           BIGINT        AUTO_INCREMENT PRIMARY KEY,
    author_id    BIGINT        NOT NULL,
    title        VARCHAR(120)  NOT NULL CHECK (CHAR_LENGTH(title) BETWEEN 10 AND 120),
    body_md      MEDIUMTEXT    NOT NULL,
    division     VARCHAR(10)   NOT NULL CHECK (division IN ('work', 'nonwork')),
    primary_type VARCHAR(64)   NOT NULL,             -- types.code
    ai_badge     VARCHAR(20)   NOT NULL CHECK (ai_badge IN ('ai_generated', 'ai_assisted', 'handmade')),
    ai_tools     JSON          NOT NULL DEFAULT (JSON_ARRAY()),   -- JSON 배열
    prompts      MEDIUMTEXT    NOT NULL DEFAULT (''),
    gitlab_url   VARCHAR(2000) CHECK (gitlab_url IS NULL OR REGEXP_LIKE(gitlab_url, '^https?://')),
    zip_file_id  CHAR(36),                           -- files.id
    idea_id      BIGINT,                             -- ideas.id
    created_at   DATETIME(6)   NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    updated_at   DATETIME(6)   NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    deleted_at   DATETIME(6),
    CHECK (gitlab_url IS NOT NULL OR zip_file_id IS NOT NULL)
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE work_types (
    work_id   BIGINT      NOT NULL,
    type_code VARCHAR(64) NOT NULL,
    PRIMARY KEY (work_id, type_code)
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE work_images (
    work_id BIGINT   NOT NULL,
    file_id CHAR(36) NOT NULL,
    sort    SMALLINT NOT NULL,
    PRIMARY KEY (work_id, file_id),
    UNIQUE (work_id, sort)
) DEFAULT CHARSET = utf8mb4;

-- ---------------------------------------------------------------------
-- 반응: 조회 / 별점 / 댓글
-- ---------------------------------------------------------------------

CREATE TABLE work_views (
    work_id   BIGINT NOT NULL,
    user_id   BIGINT NOT NULL,
    view_date DATE   NOT NULL,
    PRIMARY KEY (work_id, user_id, view_date)
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE ratings (
    work_id    BIGINT      NOT NULL,
    user_id    BIGINT      NOT NULL,
    score      TINYINT     NOT NULL CHECK (score BETWEEN 1 AND 5),
    rated_date DATE        NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    PRIMARY KEY (work_id, user_id)
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE comments (
    id         BIGINT      AUTO_INCREMENT PRIMARY KEY,
    work_id    BIGINT,
    idea_id    BIGINT,
    author_id  BIGINT      NOT NULL,
    body       TEXT        NOT NULL CHECK (CHAR_LENGTH(body) BETWEEN 1 AND 3000),
    created_at DATETIME(6) NOT NULL DEFAULT (UTC_TIMESTAMP(6)),
    deleted_at DATETIME(6),
    CHECK ((work_id IS NULL AND idea_id IS NOT NULL) OR (work_id IS NOT NULL AND idea_id IS NULL))
) DEFAULT CHARSET = utf8mb4;

CREATE TABLE drafts (
    id         CHAR(36)     PRIMARY KEY,
    author_id  BIGINT       NOT NULL,
    kind       VARCHAR(10)  NOT NULL CHECK (kind IN ('work', 'idea')),
    title      VARCHAR(200) NOT NULL DEFAULT '',
    payload    MEDIUMTEXT   NOT NULL,                -- JSON 문자열
    updated_at DATETIME(6)  NOT NULL DEFAULT (UTC_TIMESTAMP(6))
) DEFAULT CHARSET = utf8mb4;

-- ---------------------------------------------------------------------
-- 편의 뷰
-- ---------------------------------------------------------------------

CREATE VIEW work_totals AS
SELECT w.id AS work_id,
       COALESCE(v.views, 0)         AS view_count,
       COALESCE(r.rating_count, 0)  AS rating_count,
       COALESCE(r.rating_sum, 0)    AS rating_sum,
       COALESCE(c.comment_count, 0) AS comment_count
  FROM works w
  LEFT JOIN (SELECT work_id, COUNT(*) AS views FROM work_views GROUP BY work_id) v ON v.work_id = w.id
  LEFT JOIN (SELECT work_id, COUNT(*) AS rating_count, SUM(score) AS rating_sum FROM ratings GROUP BY work_id) r ON r.work_id = w.id
  LEFT JOIN (SELECT work_id, COUNT(*) AS comment_count FROM comments
              WHERE work_id IS NOT NULL AND deleted_at IS NULL GROUP BY work_id) c ON c.work_id = w.id;

CREATE VIEW idea_totals AS
SELECT i.id AS idea_id,
       (SELECT COUNT(*) FROM idea_empathies e WHERE e.idea_id = i.id) AS empathy_count,
       (SELECT COUNT(*) FROM idea_builders b WHERE b.idea_id = i.id)  AS builder_count,
       (SELECT MIN(w.id) FROM works w WHERE w.idea_id = i.id AND w.deleted_at IS NULL) AS done_work_id
  FROM ideas i;

-- =====================================================================
-- 랭킹: 규칙은 db/duckdb/0001_init.sql 머리말과 같다.
-- ISO 주(월요일 시작): WEEKDAY() 는 월요일 = 0.
-- =====================================================================

DELIMITER //

CREATE FUNCTION period_start(kind VARCHAR(5), d DATE) RETURNS DATE DETERMINISTIC
RETURN CASE kind
    WHEN 'day'   THEN d
    WHEN 'week'  THEN d - INTERVAL WEEKDAY(d) DAY
    WHEN 'month' THEN d - INTERVAL (DAYOFMONTH(d) - 1) DAY
    WHEN 'year'  THEN d - INTERVAL (DAYOFYEAR(d) - 1) DAY
END //

CREATE FUNCTION period_end(kind VARCHAR(5), d DATE) RETURNS DATE DETERMINISTIC
RETURN CASE kind
    WHEN 'day'   THEN period_start(kind, d) + INTERVAL 1 DAY
    WHEN 'week'  THEN period_start(kind, d) + INTERVAL 7 DAY
    WHEN 'month' THEN period_start(kind, d) + INTERVAL 1 MONTH
    WHEN 'year'  THEN period_start(kind, d) + INTERVAL 1 YEAR
END //

CREATE FUNCTION prev_period_start(kind VARCHAR(5), d DATE) RETURNS DATE DETERMINISTIC
RETURN period_start(kind, period_start(kind, d) - INTERVAL 1 DAY) //

-- 기간 종류 + 기준일 + 범위로 순위와 직전 순위를 함께. 사용 예: CALL ranking('week', '2026-12-19', 'all');
CREATE PROCEDURE ranking(IN kind VARCHAR(5), IN d DATE, IN scope_s VARCHAR(80))
READS SQL DATA
BEGIN
    DECLARE s  DATE DEFAULT period_start(kind, d);
    DECLARE e  DATE DEFAULT period_end(kind, d);
    DECLARE ps DATE DEFAULT prev_period_start(kind, d);
    WITH pr AS (
        SELECT 'cur' AS p, s AS ps_, e AS pe_ UNION ALL SELECT 'prev', ps, s
    ), v AS (
        SELECT pr.p, wv.work_id, COUNT(*) AS views
          FROM pr JOIN work_views wv ON wv.view_date >= pr.ps_ AND wv.view_date < pr.pe_
         GROUP BY pr.p, wv.work_id
    ), r AS (
        SELECT pr.p, rt.work_id, COUNT(*) AS rating_count, SUM(rt.score) AS rating_sum
          FROM pr JOIN ratings rt ON rt.rated_date >= pr.ps_ AND rt.rated_date < pr.pe_
         GROUP BY pr.p, rt.work_id
    ), k AS (
        SELECT p, work_id FROM v UNION SELECT p, work_id FROM r
    ), a AS (
        SELECT k.p, w.id AS work_id, w.created_at,
               COALESCE(v.views, 0)        AS views,
               COALESCE(r.rating_count, 0) AS rating_count,
               COALESCE(r.rating_sum, 0)   AS rating_sum,
               COALESCE(v.views, 0) * 1 + COALESCE(r.rating_sum, 0) * 2 AS score
          FROM k
          JOIN works w ON w.id = k.work_id
          LEFT JOIN v ON v.p = k.p AND v.work_id = k.work_id
          LEFT JOIN r ON r.p = k.p AND r.work_id = k.work_id
         WHERE w.deleted_at IS NULL
           AND (scope_s = 'all' OR w.division = scope_s OR CONCAT('type:', w.primary_type) = scope_s)
    ), ranked AS (
        SELECT a.*, ROW_NUMBER() OVER (PARTITION BY p ORDER BY score DESC, views DESC, created_at, work_id) AS rnk
          FROM a
    )
    SELECT kind AS period, s AS period_start,
           cur.rnk AS `rank`, cur.work_id, cur.views, cur.rating_count, cur.rating_sum, cur.score,
           prev.rnk AS prev_rank,
           CAST(prev.rnk AS SIGNED) - CAST(cur.rnk AS SIGNED) AS delta   -- 양수 = 상승
      FROM ranked cur
      LEFT JOIN ranked prev ON prev.p = 'prev' AND prev.work_id = cur.work_id
     WHERE cur.p = 'cur'
     ORDER BY cur.rnk;
END //

-- 급상승: 등록 7일 지난 작업물 중 기준일 조회수가 직전 7일 평균보다 30% 이상 늘고 10회 이상
CREATE PROCEDURE rising(IN d DATE, IN scope_s VARCHAR(80))
READS SQL DATA
BEGIN
    SELECT work_id, today, usual, (today - usual) / usual AS growth
      FROM (
        SELECT w.id AS work_id,
               SUM(wv.view_date = d) AS today,
               SUM(wv.view_date < d) / 7 AS usual
          FROM works w
          JOIN work_views wv ON wv.work_id = w.id
                            AND wv.view_date >= d - INTERVAL 7 DAY AND wv.view_date <= d
         WHERE w.deleted_at IS NULL
           AND DATE(w.created_at) <= d - INTERVAL 7 DAY
           AND (scope_s = 'all' OR w.division = scope_s OR CONCAT('type:', w.primary_type) = scope_s)
         GROUP BY w.id
      ) t
     WHERE today >= 10 AND usual > 0 AND (today - usual) / usual >= 0.3;
END //

DELIMITER ;
