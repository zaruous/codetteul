-- =====================================================================
-- 코드뜰(codetteul) 스키마 — DuckDB (개발용, 빠른 작업을 위해 우선 사용)
-- 나중에 PostgreSQL 로 옮길 수 있게 표준 SQL 위주로 쓴다.
--
-- DuckDB 에는 트리거가 없다. 아래 규칙은 서버(Rust)가 트랜잭션 안에서 검사한다.
--   * 별점: 1인 1회(PK로도 막힘), 본인 작업물 평가 금지
--   * 조회: 사람당 하루 1회(PK로도 막힘), 작성자 본인 조회는 기록하지 않음
--   * 유형: 최대 3개, 대표 유형은 그중 하나, 작업물과 같은 구분의 유형만
-- 외래 키(FK)는 DuckDB 의 수정 제약을 피하려고 걸지 않고, 관계는 주석으로 적는다.
--
-- 시각은 UTC(TIMESTAMP), 날짜 칸(view_date, rated_date)은 한국 날짜(Asia/Seoul)를 서버가 넣는다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 사용자 / 분류
-- ---------------------------------------------------------------------

CREATE SEQUENCE users_id_seq START 1;
CREATE TABLE users (
    id            BIGINT    PRIMARY KEY DEFAULT nextval('users_id_seq'),
    login_id      VARCHAR   NOT NULL UNIQUE CHECK (regexp_full_match(login_id, '[a-z0-9._-]{3,40}')),
    display_name  VARCHAR   NOT NULL CHECK (length(display_name) BETWEEN 1 AND 40),
    team          VARCHAR   NOT NULL DEFAULT '',
    password_hash VARCHAR   NOT NULL,                -- argon2id
    created_at    TIMESTAMP NOT NULL DEFAULT current_timestamp
);

CREATE TABLE types (
    code     VARCHAR  PRIMARY KEY CHECK (regexp_full_match(code, '[a-z0-9-]+')),
    division VARCHAR  NOT NULL CHECK (division IN ('work', 'nonwork')),
    name     VARCHAR  NOT NULL,
    sort     SMALLINT NOT NULL
);

INSERT INTO types (code, division, name, sort) VALUES
    ('automation',   'work',    '업무 자동화 툴',   1),
    ('module',       'work',    '시스템 모듈',      2),
    ('library',      'work',    '공통 라이브러리',  3),
    ('infra',        'work',    '인프라와 DevOps',  4),
    ('data-ai',      'work',    '데이터와 AI',      5),
    ('docs',         'work',    '문서와 가이드',    6),
    ('side',         'nonwork', '사이드 프로젝트',  1),
    ('productivity', 'nonwork', '개발 생산성',      2),
    ('study',        'nonwork', '학습과 스터디',    3),
    ('ai-lab',       'nonwork', 'AI 실험',          4),
    ('fun',          'nonwork', '게임과 재미',      5);

-- ---------------------------------------------------------------------
-- 파일(캡처 이미지, ZIP)
-- ---------------------------------------------------------------------

CREATE TABLE files (
    id          UUID      PRIMARY KEY,
    owner_id    BIGINT    NOT NULL,                  -- users.id
    kind        VARCHAR   NOT NULL CHECK (kind IN ('image', 'zip')),
    orig_name   VARCHAR   NOT NULL,
    stored_path VARCHAR   NOT NULL,                  -- UPLOAD_DIR 기준 상대 경로
    mime        VARCHAR   NOT NULL,
    size_bytes  BIGINT    NOT NULL CHECK (size_bytes >= 0),
    created_at  TIMESTAMP NOT NULL DEFAULT current_timestamp
);

-- ---------------------------------------------------------------------
-- 아이디어
-- ---------------------------------------------------------------------

CREATE SEQUENCE ideas_id_seq START 1;
CREATE TABLE ideas (
    id         BIGINT    PRIMARY KEY DEFAULT nextval('ideas_id_seq'),
    author_id  BIGINT    NOT NULL,                   -- users.id
    title      VARCHAR   NOT NULL CHECK (length(title) BETWEEN 5 AND 100),
    body_md    VARCHAR   NOT NULL,
    division   VARCHAR   CHECK (division IN ('work', 'nonwork')),   -- NULL = 상관없음
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    updated_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    deleted_at TIMESTAMP
);

CREATE TABLE idea_empathies (                         -- 공감: 1인 1회
    idea_id    BIGINT    NOT NULL,                   -- ideas.id
    user_id    BIGINT    NOT NULL,                   -- users.id
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    PRIMARY KEY (idea_id, user_id)
);

CREATE TABLE idea_builders (                          -- "만들어볼게요"
    idea_id    BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    PRIMARY KEY (idea_id, user_id)
);

-- ---------------------------------------------------------------------
-- 작업물
-- ---------------------------------------------------------------------

CREATE SEQUENCE works_id_seq START 1;
CREATE TABLE works (
    id           BIGINT    PRIMARY KEY DEFAULT nextval('works_id_seq'),
    author_id    BIGINT    NOT NULL,                 -- users.id
    title        VARCHAR   NOT NULL CHECK (length(title) BETWEEN 10 AND 120),
    body_md      VARCHAR   NOT NULL,
    division     VARCHAR   NOT NULL CHECK (division IN ('work', 'nonwork')),
    primary_type VARCHAR   NOT NULL,                 -- types.code, 대표 유형(유형별 랭킹 기준)
    ai_badge     VARCHAR   NOT NULL CHECK (ai_badge IN ('ai_generated', 'ai_assisted', 'handmade')),
    ai_tools     VARCHAR[] NOT NULL DEFAULT [],
    prompts      VARCHAR   NOT NULL DEFAULT '',
    gitlab_url   VARCHAR   CHECK (gitlab_url IS NULL OR regexp_matches(gitlab_url, '^https?://')),
    zip_file_id  UUID,                               -- files.id
    idea_id      BIGINT,                             -- ideas.id: 이 아이디어를 보고 만든 작업물(아이디어는 "완성")
    created_at   TIMESTAMP NOT NULL DEFAULT current_timestamp,   -- 등록 시각 = 공개 시각
    updated_at   TIMESTAMP NOT NULL DEFAULT current_timestamp,
    deleted_at   TIMESTAMP,                          -- 삭제는 표시만
    CHECK (gitlab_url IS NOT NULL OR zip_file_id IS NOT NULL)
);

CREATE TABLE work_types (                             -- 최대 3개(서버 검사)
    work_id   BIGINT  NOT NULL,                      -- works.id
    type_code VARCHAR NOT NULL,                      -- types.code
    PRIMARY KEY (work_id, type_code)
);

CREATE TABLE work_images (                            -- 캡처 갤러리, sort 0 = 썸네일
    work_id BIGINT   NOT NULL,
    file_id UUID     NOT NULL,
    sort    SMALLINT NOT NULL,
    PRIMARY KEY (work_id, file_id),
    UNIQUE (work_id, sort)
);

-- ---------------------------------------------------------------------
-- 반응: 조회 / 별점 / 댓글  (랭킹은 이 원본을 기간별로 합산해 바로 계산)
-- ---------------------------------------------------------------------

CREATE TABLE work_views (                             -- 사람당 하루 1회
    work_id   BIGINT NOT NULL,
    user_id   BIGINT NOT NULL,
    view_date DATE   NOT NULL,                       -- 한국 날짜
    PRIMARY KEY (work_id, user_id, view_date)
);

CREATE TABLE ratings (                                -- 1인 1회, 수정 없음
    work_id    BIGINT    NOT NULL,
    user_id    BIGINT    NOT NULL,
    score      TINYINT   NOT NULL CHECK (score BETWEEN 1 AND 5),
    rated_date DATE      NOT NULL,                   -- 한국 날짜(기간 랭킹용)
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    PRIMARY KEY (work_id, user_id)
);

CREATE SEQUENCE comments_id_seq START 1;
CREATE TABLE comments (
    id         BIGINT    PRIMARY KEY DEFAULT nextval('comments_id_seq'),
    work_id    BIGINT,
    idea_id    BIGINT,
    author_id  BIGINT    NOT NULL,
    body       VARCHAR   NOT NULL CHECK (length(body) BETWEEN 1 AND 3000),
    created_at TIMESTAMP NOT NULL DEFAULT current_timestamp,
    deleted_at TIMESTAMP,
    CHECK ((work_id IS NULL) <> (idea_id IS NULL))
);

CREATE TABLE drafts (                                 -- 임시 저장
    id         UUID      PRIMARY KEY,
    author_id  BIGINT    NOT NULL,
    kind       VARCHAR   NOT NULL CHECK (kind IN ('work', 'idea')),
    title      VARCHAR   NOT NULL DEFAULT '',
    payload    VARCHAR   NOT NULL,                   -- JSON 문자열
    updated_at TIMESTAMP NOT NULL DEFAULT current_timestamp
);

-- ---------------------------------------------------------------------
-- 편의 뷰: 작업물 누적 값(조회수, 별점, 댓글 수)
-- ---------------------------------------------------------------------

CREATE VIEW work_totals AS
SELECT w.id AS work_id,
       coalesce(v.views, 0)        AS view_count,
       coalesce(r.rating_count, 0) AS rating_count,
       coalesce(r.rating_sum, 0)   AS rating_sum,
       coalesce(c.comment_count, 0) AS comment_count
  FROM works w
  LEFT JOIN (SELECT work_id, count(*) AS views FROM work_views GROUP BY work_id) v ON v.work_id = w.id
  LEFT JOIN (SELECT work_id, count(*) AS rating_count, sum(score) AS rating_sum FROM ratings GROUP BY work_id) r ON r.work_id = w.id
  LEFT JOIN (SELECT work_id, count(*) AS comment_count FROM comments
              WHERE work_id IS NOT NULL AND deleted_at IS NULL GROUP BY work_id) c ON c.work_id = w.id;

CREATE VIEW idea_totals AS
SELECT i.id AS idea_id,
       (SELECT count(*) FROM idea_empathies e WHERE e.idea_id = i.id) AS empathy_count,
       (SELECT count(*) FROM idea_builders b WHERE b.idea_id = i.id)  AS builder_count,
       (SELECT min(w.id) FROM works w WHERE w.idea_id = i.id AND w.deleted_at IS NULL) AS done_work_id
  FROM ideas i;

-- =====================================================================
-- 랭킹: 일간 / 주간 / 월간 / 연간
--
-- * 기간    day = 그날 / week = ISO 주(월요일 시작) / month = 1일 시작 / year = 1월 1일 시작  (한국 날짜)
-- * 점수    = 기간 조회수 x 1 + 기간에 받은 별점 합 x 2
-- * 동점    = 조회수 많은 순 -> 먼저 등록된 순 -> id 순
-- * 범위    = 'all' | 'work' | 'nonwork' | 'type:<대표 유형 코드>'
-- * 변동    = 직전 같은 종류 기간(어제/지난주/지난달/작년)의 순위 - 이번 순위, 직전에 없으면 신규(prev_rank NULL)
-- * 기간 안에 조회나 별점이 하나라도 있는 작업물만 순위에 들어간다
--
-- 사용 예: SELECT * FROM ranking('week', DATE '2026-12-19', 'all') ORDER BY rank LIMIT 10;
-- =====================================================================

CREATE MACRO period_start(kind, d) AS
    CASE kind
        WHEN 'day'   THEN CAST(d AS DATE)
        WHEN 'week'  THEN CAST(date_trunc('week',  CAST(d AS DATE)) AS DATE)
        WHEN 'month' THEN CAST(date_trunc('month', CAST(d AS DATE)) AS DATE)
        WHEN 'year'  THEN CAST(date_trunc('year',  CAST(d AS DATE)) AS DATE)
    END;

CREATE MACRO period_end(kind, d) AS
    CASE kind
        WHEN 'day'   THEN CAST(period_start(kind, d) + INTERVAL 1 DAY   AS DATE)
        WHEN 'week'  THEN CAST(period_start(kind, d) + INTERVAL 7 DAY   AS DATE)
        WHEN 'month' THEN CAST(period_start(kind, d) + INTERVAL 1 MONTH AS DATE)
        WHEN 'year'  THEN CAST(period_start(kind, d) + INTERVAL 1 YEAR  AS DATE)
    END;

-- 직전 같은 종류 기간의 시작일 = 이번 기간 시작 전날이 속한 기간의 시작일
CREATE MACRO prev_period_start(kind, d) AS
    period_start(kind, CAST(period_start(kind, d) - INTERVAL 1 DAY AS DATE));

-- 한 기간의 순위
CREATE MACRO period_rank(s, e, scope_s) AS TABLE
WITH v AS (
    SELECT work_id, count(*) AS views
      FROM work_views WHERE view_date >= s AND view_date < e GROUP BY work_id
), r AS (
    SELECT work_id, count(*) AS rating_count, sum(score) AS rating_sum
      FROM ratings WHERE rated_date >= s AND rated_date < e GROUP BY work_id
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
       AND (scope_s = 'all' OR w.division = scope_s OR 'type:' || w.primary_type = scope_s)
)
SELECT work_id, views, rating_count, rating_sum, score,
       row_number() OVER (ORDER BY score DESC, views DESC, created_at, work_id) AS rank
  FROM a;

-- 기간 종류 + 기준일 + 범위로 순위와 직전 순위를 함께
CREATE MACRO ranking(kind, d, scope_s) AS TABLE
SELECT kind AS period,
       period_start(kind, d) AS period_start,
       cur.rank, cur.work_id, cur.views, cur.rating_count, cur.rating_sum, cur.score,
       prev.rank AS prev_rank,
       CASE WHEN prev.rank IS NULL THEN NULL ELSE prev.rank - cur.rank END AS delta   -- 양수 = 상승
  FROM period_rank(period_start(kind, d), period_end(kind, d), scope_s) cur
  LEFT JOIN period_rank(prev_period_start(kind, d), period_start(kind, d), scope_s) prev
         ON prev.work_id = cur.work_id;

-- 급상승: 등록 7일 지난 작업물 중 기준일 조회수가 직전 7일 평균보다 30% 이상 늘고 10회 이상
CREATE MACRO rising(d, scope_s) AS TABLE
WITH t AS (
    SELECT w.id AS work_id,
           count(*) FILTER (WHERE wv.view_date = d) AS today,
           count(*) FILTER (WHERE wv.view_date >= CAST(d - INTERVAL 7 DAY AS DATE) AND wv.view_date < d) / 7.0 AS usual
      FROM works w
      JOIN work_views wv ON wv.work_id = w.id
                        AND wv.view_date >= CAST(d - INTERVAL 7 DAY AS DATE) AND wv.view_date <= d
     WHERE w.deleted_at IS NULL
       AND CAST(w.created_at AS DATE) <= CAST(d - INTERVAL 7 DAY AS DATE)
       AND (scope_s = 'all' OR w.division = scope_s OR 'type:' || w.primary_type = scope_s)
     GROUP BY w.id
)
SELECT work_id, today, usual,
       CASE WHEN usual > 0 THEN (today - usual) / usual END AS growth
  FROM t
 WHERE today >= 10 AND usual > 0 AND (today - usual) / usual >= 0.3;
