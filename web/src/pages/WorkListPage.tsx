import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Breadcrumb, Delta, Empty } from '../components/Bits';
import { WorkCard } from '../components/WorkCard';
import { AI_BADGE_ORDER, AI_BADGES, DIVISIONS, typeDef } from '../data/categories';
import { publicWorks, useAppState } from '../data/store';
import type { AiBadge, Division } from '../data/types';
import { fmtNum } from '../lib/format';
import { todayDate } from '../lib/period';
import { avgRating, computeRanking } from '../lib/ranking';
import NotFoundPage from './NotFoundPage';
import '../styles/cards-extra.css';

type Sort = 'latest' | 'rating' | 'views';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'latest', label: '최신순' },
  { key: 'rating', label: '별점순' },
  { key: 'views', label: '조회순' },
];

export default function WorkListPage({ division }: { division: Division }) {
  const { type } = useParams();
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const badge = (sp.get('badge') ?? '') as AiBadge | '';
  const sort = (sp.get('sort') ?? 'latest') as Sort;

  const td = type ? typeDef(type) : undefined;
  const invalidType = !!type && (!td || td.division !== division);

  /** 구분·유형까지만 거른 목록. 비어 있으면 "아직 없음", 아니면 필터 결과 없음으로 나눈다. */
  const base = useMemo(() => publicWorks(s).filter((w) => w.division === division && (!type || w.types.includes(type))), [s.works, division, type]);

  const list = useMemo(() => {
    const l = base.filter((w) => !badge || w.aiBadge === badge);
    if (sort === 'rating') l.sort((a, b) => avgRating(b) - avgRating(a) || b.ratingCount - a.ratingCount);
    else if (sort === 'views') l.sort((a, b) => b.viewsTotal - a.viewsTotal);
    else l.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return l;
  }, [base, badge, sort]);

  const ranking = useMemo(() => (type ? computeRanking(publicWorks(s), 'week', todayDate(), `type:${type}`).slice(0, 5) : []), [s.works, type]);

  if (invalidType) return <NotFoundPage />;

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(sp);
    if (v) next.set(k, v);
    else next.delete(k);
    setSp(next, { replace: true });
  };

  const crumbs = [{ label: '홈', to: '/' }, { label: DIVISIONS[division], to: td ? `/${division}` : undefined }];
  if (td) crumbs.push({ label: td.name, to: undefined });

  return (
    <div>
      <Breadcrumb items={crumbs} />
      <div className="page-head">
        <h1>{td ? td.name : DIVISIONS[division]}</h1>
        <p className="muted">작업물 {fmtNum(list.length)}개</p>
      </div>

      {td && ranking.length > 0 && (
        <section className="panel type-rank" aria-labelledby="type-rank-h">
          <div className="panel-head">
            <h2 id="type-rank-h">{td.name} 랭킹</h2>
            <span className="muted">대표 유형 기준 · 이번 주</span>
            <Link to={`/?scope=type:${td.code}`} className="panel-more">
              전체 랭킹 보기
            </Link>
          </div>
          <ol className="mini-list">
            {ranking.map((r) => (
              <li key={r.work.id}>
                <span className={'mini-rank' + (r.rank <= 3 ? ' strong' : '')}>{r.rank}</span>
                <Delta delta={r.delta} />
                <div className="mini-body">
                  <Link to={`/works/${r.work.id}`} className="mini-title">
                    {r.work.title}
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="filters">
        <div className="seg" role="group" aria-label="AI 배지 필터">
          <button className={'chip' + (!badge ? ' active' : '')} aria-pressed={!badge} onClick={() => setParam('badge', '')}>
            전체
          </button>
          {AI_BADGE_ORDER.map((b) => (
            <button key={b} className={'chip' + (badge === b ? ' active' : '')} aria-pressed={badge === b} onClick={() => setParam('badge', b)}>
              {AI_BADGES[b].label}
            </button>
          ))}
        </div>
        <label className="field-inline">
          <span className="sr-only">정렬</span>
          <select className="input" value={sort} onChange={(e) => setParam('sort', e.target.value === 'latest' ? '' : e.target.value)}>
            {SORTS.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {list.length === 0 ? (
        base.length === 0 ? (
          <Empty>
            <p className="empty-title">{td ? `아직 ${td.name} 작업물이 없어요.` : `아직 ${DIVISIONS[division]} 작업물이 없어요.`}</p>
            만든 것이 있다면 처음으로 올려 보세요.
            <div className="empty-actions">
              <Link to="/new?tab=work" className="btn btn-primary">
                작업물 올리기
              </Link>
            </div>
          </Empty>
        ) : (
          <Empty>
            <p className="empty-title">필터에 맞는 작업물이 없어요.</p>
            {badge ? `'${AI_BADGES[badge].label}' 배지가 붙은 작업물이 아직 없어요.` : '다른 조건으로 찾아보세요.'}
            <div className="empty-actions">
              <button type="button" className="btn" onClick={() => setParam('badge', '')}>
                필터 지우기
              </button>
            </div>
          </Empty>
        )
      ) : (
        <div className="work-grid work-grid-bento">
          {list.map((w) => (
            <WorkCard key={w.id} work={w} />
          ))}
        </div>
      )}
    </div>
  );
}
