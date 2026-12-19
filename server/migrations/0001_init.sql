-- =====================================================================
-- 코드뜰(codetteul) 초기 스키마 — PostgreSQL 16
-- 반드시 codetteul DB 에서만 실행한다. 다른 DB/테이블은 건드리지 않는다.
-- 날짜 기준은 한국 시간(Asia/Seoul). 주(週)는 ISO 주: 월요일 시작.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 공통 함수
-- ---------------------------------------------------------------------

-- 타임스탬프를 한국 날짜로
CREATE FUNCTION kst_date(ts timestamptz) RETURNS date
LANGUAGE sql STABLE AS $$ SELECT (ts AT TIME ZONE 'Asia/Seoul')::date $$;

-- ---------------------------------------------------------------------
-- 사용자 / 분류
-- ---------------------------------------------------------------------

CREATE TABLE users (
    id            BIGSERIAL   PRIMARY KEY,
    login_id      TEXT        NOT NULL UNIQUE CHECK (login_id ~ '^[a-z0-9._-]{3,40}$'),
    display_name  TEXT        NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
    team          TEXT        NOT NULL DEFAULT '',
    password_hash TEXT        NOT NULL,              -- argon2id
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE types (
    code     TEXT     PRIMARY KEY CHECK (code ~ '^[a-z0-9-]+$'),
    division TEXT     NOT NULL CHECK (division IN ('work', 'nonwork')),
    name     TEXT     NOT NULL,
    sort     SMALLINT NOT NULL,
    UNIQUE (code, division)                          -- 작업물 유형의 구분 일치 검사용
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
    id          UUID        PRIMARY KEY,
    owner_id    BIGINT      NOT NULL REFERENCES users(id),
    kind        TEXT        NOT NULL CHECK (kind IN ('image', 'zip')),
    orig_name   TEXT        NOT NULL,
    stored_path TEXT        NOT NULL,                -- UPLOAD_DIR 기준 상대 경로
    mime        TEXT        NOT NULL,
    size_bytes  BIGINT      NOT NULL CHECK (size_bytes >= 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 아이디어
-- ---------------------------------------------------------------------

CREATE TABLE ideas (
    id            BIGSERIAL   PRIMARY KEY,
    author_id     BIGINT      NOT NULL REFERENCES users(id),
    title         TEXT        NOT NULL CHECK (char_length(title) BETWEEN 5 AND 100),
    body_md       TEXT        NOT NULL,
    division      TEXT        CHECK (division IN ('work', 'nonwork')),   -- NULL = 상관없음
    empathy_count INT         NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at    TIMESTAMPTZ
);

CREATE TABLE idea_empathies (                         -- 공감: 1인 1회
    idea_id    BIGINT      NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (idea_id, user_id)
);

CREATE TABLE idea_builders (                          -- "만들어볼게요"
    idea_id    BIGINT      NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (idea_id, user_id)
);

-- ---------------------------------------------------------------------
-- 작업물
-- ---------------------------------------------------------------------

CREATE TABLE works (
    id            BIGSERIAL   PRIMARY KEY,
    author_id     BIGINT      NOT NULL REFERENCES users(id),
    title         TEXT        NOT NULL CHECK (char_length(title) BETWEEN 10 AND 120),
    body_md       TEXT        NOT NULL,
    division      TEXT        NOT NULL CHECK (division IN ('work', 'nonwork')),
    primary_type  TEXT        NOT NULL,              -- 대표 유형(유형별 랭킹 기준)
    ai_badge      TEXT        NOT NULL CHECK (ai_badge IN ('ai_generated', 'ai_assisted', 'handmade')),
    ai_tools      TEXT[]      NOT NULL DEFAULT '{}',
    prompts       TEXT        NOT NULL DEFAULT '',
    gitlab_url    TEXT        CHECK (gitlab_url ~ '^https?://'),
    zip_file_id   UUID        REFERENCES files(id),
    idea_id       BIGINT      REFERENCES ideas(id),  -- 이 아이디어를 보고 만든 작업물이면 연결(아이디어는 "완성")
    -- 누적 값(트리거가 관리)
    view_count    BIGINT      NOT NULL DEFAULT 0,
    rating_sum    INT         NOT NULL DEFAULT 0,
    rating_count  INT         NOT NULL DEFAULT 0,
    comment_count INT         NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),  -- 등록 시각(= 공개 시각, 임시 저장은 drafts 테이블)
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at    TIMESTAMPTZ,                         -- 삭제는 표시만(과거 랭킹 기록 보존)
    CHECK (gitlab_url IS NOT NULL OR zip_file_id IS NOT NULL),
    UNIQUE (id, division),
    FOREIGN KEY (primary_type, division) REFERENCES types(code, division)
);

CREATE INDEX works_list_idx    ON works (division, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX works_primary_idx ON works (primary_type)              WHERE deleted_at IS NULL;
CREATE INDEX works_author_idx  ON works (author_id);
CREATE INDEX works_idea_idx    ON works (idea_id) WHERE idea_id IS NOT NULL;

-- 작업물 유형: 최대 3개, 작업물과 같은 구분의 유형만
CREATE TABLE work_types (
    work_id   BIGINT NOT NULL,
    division  TEXT   NOT NULL,
    type_code TEXT   NOT NULL,
    PRIMARY KEY (work_id, type_code),
    FOREIGN KEY (work_id, division)  REFERENCES works(id, division) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (type_code, division) REFERENCES types(code, division)
);
CREATE INDEX work_types_type_idx ON work_types (type_code);

CREATE TABLE work_images (                            -- 캡처 갤러리. sort 0 = 썸네일
    work_id BIGINT   NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    file_id UUID     NOT NULL REFERENCES files(id),
    sort    SMALLINT NOT NULL,
    PRIMARY KEY (work_id, file_id),
    UNIQUE (work_id, sort)
);

-- ---------------------------------------------------------------------
-- 반응: 조회 / 별점 / 댓글
-- ---------------------------------------------------------------------

-- 조회: 사람당 하루 1회(한국 날짜 기준). 작성자 본인 조회는 기록하지 않는다(트리거).
CREATE TABLE work_views (
    work_id   BIGINT NOT NULL REFERENCES works(id),
    user_id   BIGINT NOT NULL REFERENCES users(id),
    view_date DATE   NOT NULL DEFAULT kst_date(now()),
    PRIMARY KEY (work_id, user_id, view_date)
);

-- 별점: 1인 1회(PK), 본인 작업물 평가 금지(트리거), 수정 없음
CREATE TABLE ratings (
    work_id    BIGINT      NOT NULL REFERENCES works(id),
    user_id    BIGINT      NOT NULL REFERENCES users(id),
    score      SMALLINT    NOT NULL CHECK (score BETWEEN 1 AND 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (work_id, user_id)
);

CREATE TABLE comments (
    id         BIGSERIAL   PRIMARY KEY,
    work_id    BIGINT      REFERENCES works(id),
    idea_id    BIGINT      REFERENCES ideas(id),
    author_id  BIGINT      NOT NULL REFERENCES users(id),
    body       TEXT        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 3000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CHECK ((work_id IS NULL) <> (idea_id IS NULL))
);
CREATE INDEX comments_work_idx ON comments (work_id, created_at) WHERE work_id IS NOT NULL;
CREATE INDEX comments_idea_idx ON comments (idea_id, created_at) WHERE idea_id IS NOT NULL;

-- 임시 저장
CREATE TABLE drafts (
    id         UUID        PRIMARY KEY,
    author_id  BIGINT      NOT NULL REFERENCES users(id),
    kind       TEXT        NOT NULL CHECK (kind IN ('work', 'idea')),
    title      TEXT        NOT NULL DEFAULT '',
    payload    JSONB       NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX drafts_author_idx ON drafts (author_id, updated_at DESC);

-- =====================================================================
-- 랭킹: 일간 / 주간 / 월간 / 연간
--
--   work_views, ratings ──(트리거)──> work_stats_daily  (작업물 x 날짜 집계)
--                                          │ 기간 합산
--                                          v
--                    rank_periods (기간 1건) ── rank_entries (기간 x 범위 x 순위)
--
-- * 점수     = 기간 조회수 + 2 x 기간에 받은 별점 합   (가중치는 서버 설정, 계산 결과를 저장)
-- * 동점     = 조회수 많은 순 -> 먼저 등록된 순
-- * 범위     = all | work | nonwork | type:<대표 유형 코드>
-- * 순위 변동 = 직전 같은 종류 기간의 최종 순위(prev_rank) - 이번 순위, 직전에 없으면 "신규"
--              일간은 전날, 주간은 지난주, 월간은 지난달, 연간은 작년과 비교
-- * 진행 중 기간(status=open)은 서버가 10분마다 다시 계산, 기간이 끝나면 한 번 더 계산 후 final 고정
-- =====================================================================

CREATE TABLE work_stats_daily (
    stat_date    DATE   NOT NULL,                    -- 한국 날짜
    work_id      BIGINT NOT NULL REFERENCES works(id),
    views        INT    NOT NULL DEFAULT 0,
    rating_count INT    NOT NULL DEFAULT 0,
    rating_sum   INT    NOT NULL DEFAULT 0,
    PRIMARY KEY (stat_date, work_id)
);
CREATE INDEX work_stats_daily_work_idx ON work_stats_daily (work_id, stat_date);

CREATE TABLE rank_periods (
    period       TEXT        NOT NULL CHECK (period IN ('day', 'week', 'month', 'year')),
    period_start DATE        NOT NULL,               -- 포함
    period_end   DATE        NOT NULL,               -- 미포함(다음 기간 시작일)
    status       TEXT        NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'final')),
    computed_at  TIMESTAMPTZ,
    PRIMARY KEY (period, period_start),
    -- 기간 경계가 달력과 맞는지 검사: 일=하루, 주=월요일 시작 7일, 월=1일 시작, 연=1월 1일 시작
    CHECK (CASE period
        WHEN 'day'   THEN period_end = period_start + 1
        WHEN 'week'  THEN EXTRACT(ISODOW FROM period_start) = 1 AND period_end = period_start + 7
        WHEN 'month' THEN EXTRACT(DAY FROM period_start) = 1
                          AND period_end = (period_start + INTERVAL '1 month')::date
        WHEN 'year'  THEN EXTRACT(DOY FROM period_start) = 1
                          AND period_end = (period_start + INTERVAL '1 year')::date
    END)
);

CREATE TABLE rank_entries (
    period       TEXT          NOT NULL,
    period_start DATE          NOT NULL,
    scope        TEXT          NOT NULL CHECK (scope ~ '^(all|work|nonwork|type:[a-z0-9-]+)$'),
    rank         INT           NOT NULL CHECK (rank > 0),
    work_id      BIGINT        NOT NULL REFERENCES works(id),
    views        INT           NOT NULL,             -- 기간 조회수(조회수 막대에 사용)
    rating_count INT           NOT NULL,             -- 기간에 받은 평가 수
    rating_sum   INT           NOT NULL,
    score        NUMERIC(12,2) NOT NULL,
    prev_rank    INT,                                -- 직전 기간 최종 순위, NULL = 신규
    PRIMARY KEY (period, period_start, scope, rank),
    UNIQUE (period, period_start, scope, work_id),
    FOREIGN KEY (period, period_start) REFERENCES rank_periods(period, period_start) ON DELETE CASCADE
);
CREATE INDEX rank_entries_work_idx ON rank_entries (work_id, period, period_start);

-- =====================================================================
-- 트리거
-- =====================================================================

-- 작업물: 대표 유형은 반드시 work_types 안에 있어야 한다(트랜잭션 끝에 검사)
CREATE FUNCTION trg_works_primary_in_types() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM work_types WHERE work_id = NEW.id AND type_code = NEW.primary_type) THEN
        RAISE EXCEPTION 'primary_type(%) must be one of the work''s types', NEW.primary_type
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER works_primary_in_types
    AFTER INSERT OR UPDATE OF primary_type ON works
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION trg_works_primary_in_types();

-- 작업물 유형: 최대 3개
CREATE FUNCTION trg_work_types_max3() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM work_types WHERE work_id = NEW.work_id) >= 3 THEN
        RAISE EXCEPTION 'a work can have at most 3 types' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER work_types_max3 BEFORE INSERT ON work_types
    FOR EACH ROW EXECUTE FUNCTION trg_work_types_max3();

-- 조회: 작성자 본인 조회는 건너뛰고, 기록되면 일별 집계와 누적 조회수를 올린다
CREATE FUNCTION trg_work_views_skip_author() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM works WHERE id = NEW.work_id AND author_id = NEW.user_id) THEN
        RETURN NULL;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER work_views_skip_author BEFORE INSERT ON work_views
    FOR EACH ROW EXECUTE FUNCTION trg_work_views_skip_author();

CREATE FUNCTION trg_work_views_stats() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO work_stats_daily (stat_date, work_id, views)
    VALUES (NEW.view_date, NEW.work_id, 1)
    ON CONFLICT (stat_date, work_id) DO UPDATE SET views = work_stats_daily.views + 1;
    UPDATE works SET view_count = view_count + 1 WHERE id = NEW.work_id;
    RETURN NULL;
END $$;

CREATE TRIGGER work_views_stats AFTER INSERT ON work_views
    FOR EACH ROW EXECUTE FUNCTION trg_work_views_stats();

-- 별점: 본인 작업물 금지, 수정·삭제 금지, 기록되면 집계 반영
CREATE FUNCTION trg_ratings_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        RAISE EXCEPTION 'ratings cannot be changed' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM works WHERE id = NEW.work_id AND author_id = NEW.user_id) THEN
        RAISE EXCEPTION 'cannot rate your own work' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER ratings_guard BEFORE INSERT OR UPDATE OR DELETE ON ratings
    FOR EACH ROW EXECUTE FUNCTION trg_ratings_guard();

CREATE FUNCTION trg_ratings_stats() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO work_stats_daily (stat_date, work_id, rating_count, rating_sum)
    VALUES (kst_date(NEW.created_at), NEW.work_id, 1, NEW.score)
    ON CONFLICT (stat_date, work_id) DO UPDATE
        SET rating_count = work_stats_daily.rating_count + 1,
            rating_sum   = work_stats_daily.rating_sum + EXCLUDED.rating_sum;
    UPDATE works
       SET rating_count = rating_count + 1, rating_sum = rating_sum + NEW.score
     WHERE id = NEW.work_id;
    RETURN NULL;
END $$;

CREATE TRIGGER ratings_stats AFTER INSERT ON ratings
    FOR EACH ROW EXECUTE FUNCTION trg_ratings_stats();

-- 댓글 수(작업물만)
CREATE FUNCTION trg_comments_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' AND NEW.work_id IS NOT NULL THEN
        UPDATE works SET comment_count = comment_count + 1 WHERE id = NEW.work_id;
    ELSIF TG_OP = 'UPDATE' AND NEW.work_id IS NOT NULL
          AND OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        UPDATE works SET comment_count = comment_count - 1 WHERE id = NEW.work_id;
    END IF;
    RETURN NULL;
END $$;

CREATE TRIGGER comments_count AFTER INSERT OR UPDATE OF deleted_at ON comments
    FOR EACH ROW EXECUTE FUNCTION trg_comments_count();

-- 공감 수
CREATE FUNCTION trg_idea_empathies_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE ideas SET empathy_count = empathy_count + 1 WHERE id = NEW.idea_id;
    ELSE
        UPDATE ideas SET empathy_count = empathy_count - 1 WHERE id = OLD.idea_id;
    END IF;
    RETURN NULL;
END $$;

CREATE TRIGGER idea_empathies_count AFTER INSERT OR DELETE ON idea_empathies
    FOR EACH ROW EXECUTE FUNCTION trg_idea_empathies_count();
