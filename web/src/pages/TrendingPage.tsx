import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AiBadgeTag, Delta, Empty, RatingInline, TypeTags, ViewBar } from '../components/Bits';
import { DIVISIONS, typeName, typesOf } from '../data/categories';
import { useAppState, userById } from '../data/store';
import { fmtNum, timeAgo } from '../lib/format';
import { computeNew, computeRanking, computeRising, type RankRow } from '../lib/ranking';

export default function TrendingPage() {
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const type = sp.get('type') ?? '';

  const rows = useMemo(() => computeRanking(s.works, type || undefined), [s.works, type]);
  const pool = useMemo(() => (type ? s.works.filter((w) => w.primaryType === type) : s.works), [s.works, type]);
  const rising = useMemo(() => computeRising(pool), [pool]);
  const fresh = useMemo(() => computeNew(pool), [pool]);

  const top = rows.slice(0, 10);
  const maxViews = Math.max(1, ...top.map((r) => r.views7));

  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <h1>{type ? `${typeName(type)} 랭킹` : '이번 주 트렌딩'}</h1>
          <p className="muted">최근 7일 조회수와 별점으로 매긴 순위예요. 순위 변동은 어제와 비교했어요.</p>
        </div>
        <label className="field-inline">
          <span>유형별 랭킹</span>
          <select
            className="input"
            value={type}
            onChange={(e) => setSp(e.target.value ? { type: e.target.value } : {})}
            aria-describedby="rank-basis"
          >
            <option value="">전체</option>
            {(['work', 'nonwork'] as const).map((d) => (
              <optgroup key={d} label={DIVISIONS[d]}>
                {typesOf(d).map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <small id="rank-basis" className="muted">
            대표 유형 기준
          </small>
        </label>
      </div>

      {top.length === 0 ? (
        <Empty>이 유형에는 아직 작업물이 없어요.</Empty>
      ) : (
        <>
          <ol className="top3">
            {top.slice(0, 3).map((r) => (
              <TopCard key={r.work.id} row={r} max={maxViews} />
            ))}
          </ol>
          {top.length > 3 && (
            <ol className="rank-list" start={4}>
              {top.slice(3).map((r) => (
                <RankItem key={r.work.id} row={r} max={maxViews} />
              ))}
            </ol>
          )}
        </>
      )}

      <div className="split">
        <section className="panel" aria-labelledby="rising-h">
          <div className="panel-head">
            <h2 id="rising-h">급상승</h2>
            <span className="muted">오늘 조회수가 평소보다 많이 늘었어요</span>
          </div>
          {rising.length === 0 ? (
            <p className="muted panel-empty">지금은 급상승 작업물이 없어요.</p>
          ) : (
            <ol className="mini-list">
              {rising.map((r, i) => (
                <li key={r.work.id}>
                  <span className="mini-rank">{i + 1}</span>
                  <div className="mini-body">
                    <Link to={`/works/${r.work.id}`} className="mini-title">
                      {r.work.title}
                    </Link>
                    <div className="meta">
                      <span className="growth">평소보다 +{Math.round(r.growth * 100)}%</span>
                      <span>오늘 조회 {fmtNum(r.today)}</span>
                      <span>{typeName(r.work.primaryType)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="panel" aria-labelledby="new-h">
          <div className="panel-head">
            <h2 id="new-h">신규</h2>
            <span className="muted">최근 7일 안에 올라왔어요</span>
          </div>
          {fresh.length === 0 ? (
            <p className="muted panel-empty">최근 7일 안에 올라온 작업물이 없어요.</p>
          ) : (
            <ul className="mini-list">
              {fresh.map((w) => (
                <li key={w.id}>
                  <span className="delta delta-new">신규</span>
                  <div className="mini-body">
                    <Link to={`/works/${w.id}`} className="mini-title">
                      {w.title}
                    </Link>
                    <div className="meta">
                      <span>{userById(s, w.authorId).name}</span>
                      <span>{timeAgo(w.createdAt)}</span>
                      <RatingInline work={w} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function TopCard({ row, max }: { row: RankRow; max: number }) {
  const s = useAppState();
  const w = row.work;
  return (
    <li className={`top-card top-${row.rank}`}>
      <Link to={`/works/${w.id}`} className="top-link">
        <div className="top-rank-row">
          <span className="rank-num" aria-label={`${row.rank}위`}>
            {row.rank}
          </span>
          <Delta delta={row.delta} />
        </div>
        <h3 className="top-title">{w.title}</h3>
        <div className="tags">
          <AiBadgeTag badge={w.aiBadge} />
          <TypeTags work={w} />
        </div>
        <div className="meta">
          <span>{userById(s, w.authorId).name}</span>
          <RatingInline work={w} />
        </div>
        <ViewBar value={row.views7} max={max} />
      </Link>
    </li>
  );
}

function RankItem({ row, max }: { row: RankRow; max: number }) {
  const s = useAppState();
  const w = row.work;
  return (
    <li className="rank-item">
      <Link to={`/works/${w.id}`} className="rank-link">
        <span className="rank-num-sm" aria-label={`${row.rank}위`}>
          {row.rank}
        </span>
        <span className="rank-delta">
          <Delta delta={row.delta} />
        </span>
        <div className="rank-main">
          <span className="rank-title">{w.title}</span>
          <div className="meta">
            <AiBadgeTag badge={w.aiBadge} />
            <span>{typeName(w.primaryType)}</span>
            <span>{userById(s, w.authorId).name}</span>
            <RatingInline work={w} />
          </div>
        </div>
        <div className="rank-views">
          <ViewBar value={row.views7} max={max} />
        </div>
      </Link>
    </li>
  );
}
