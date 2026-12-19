-- 랭킹 계산: 기간 1개 x 범위 1개를 다시 계산한다. 서버(ranking.rs)가 한 트랜잭션 안에서 실행한다.
--
-- 매개변수
--   $1 period            'day' | 'week' | 'month' | 'year'
--   $2 period_start      이번 기간 시작일(포함)
--   $3 period_end        이번 기간 끝(미포함)
--   $4 scope             'all' | 'work' | 'nonwork' | 'type:<코드>'   (type 은 대표 유형 기준)
--   $5 prev_period_start 직전 같은 종류 기간의 시작일(순위 변동 비교용)
--   $6 view_weight       조회 1회 가중치 (기본 1)
--   $7 rating_weight     받은 별점 1점 가중치 (기본 2)
--   $8 max_rank          저장할 최대 순위 (기본 1000)
--
-- 1) 기간 행 만들기(또는 계산 시각 갱신)
INSERT INTO rank_periods (period, period_start, period_end, status, computed_at)
VALUES ($1, $2, $3, 'open', now())
ON CONFLICT (period, period_start) DO UPDATE SET computed_at = now()
WHERE rank_periods.status = 'open';

-- 2) 이 기간·범위의 기존 순위 지우기
DELETE FROM rank_entries WHERE period = $1 AND period_start = $2 AND scope = $4;

-- 3) 다시 계산해서 넣기
WITH agg AS (
    SELECT d.work_id,
           SUM(d.views)::int        AS views,
           SUM(d.rating_count)::int AS rating_count,
           SUM(d.rating_sum)::int   AS rating_sum
      FROM work_stats_daily d
      JOIN works w ON w.id = d.work_id AND w.deleted_at IS NULL
     WHERE d.stat_date >= $2 AND d.stat_date < $3
       AND ($4 = 'all' OR w.division = $4 OR 'type:' || w.primary_type = $4)
     GROUP BY d.work_id
), ranked AS (
    SELECT a.*,
           (a.views * $6 + a.rating_sum * $7)::numeric(12,2) AS score,
           ROW_NUMBER() OVER (
               ORDER BY a.views * $6 + a.rating_sum * $7 DESC, a.views DESC, w.created_at, w.id
           ) AS rank
      FROM agg a
      JOIN works w ON w.id = a.work_id
)
INSERT INTO rank_entries (period, period_start, scope, rank, work_id, views, rating_count, rating_sum, score, prev_rank)
SELECT $1, $2, $4, r.rank, r.work_id, r.views, r.rating_count, r.rating_sum, r.score, p.rank
  FROM ranked r
  LEFT JOIN rank_entries p
         ON p.period = $1 AND p.period_start = $5 AND p.scope = $4 AND p.work_id = r.work_id
 WHERE r.rank <= $8;

-- 4) 기간이 끝났으면(다음 날 0시 이후 마지막 계산 뒤) 고정
--    UPDATE rank_periods SET status = 'final' WHERE period = $1 AND period_start = $2;

-- ---------------------------------------------------------------------
-- 화면 조회 예: 이번 주 전체 Top 10 (순위 변동 포함)
--   SELECT e.rank, e.prev_rank,
--          CASE WHEN e.prev_rank IS NULL THEN 'new' ELSE (e.prev_rank - e.rank)::text END AS delta,
--          e.views, w.title, w.rating_sum, w.rating_count
--     FROM rank_entries e JOIN works w ON w.id = e.work_id
--    WHERE e.period = 'week' AND e.period_start = date_trunc('week', kst_date(now()))::date
--      AND e.scope = 'all' AND e.rank <= 10
--    ORDER BY e.rank;
-- ---------------------------------------------------------------------
