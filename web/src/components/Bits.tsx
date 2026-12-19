import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AI_BADGES, IDEA_KINDS, typeName } from '../data/categories';
import type { AiBadge, IdeaKind, IdeaStatus, Work } from '../data/types';
import { fmtAvg, fmtNum } from '../lib/format';
import { avgRating } from '../lib/ranking';
import { IconStar } from './Icons';

/** 외부 스킬 소개는 AI 배지 대신 '외부 스킬'을 보여 준다. */
export function AiBadgeTag({ badge, external }: { badge: AiBadge; external?: boolean }) {
  if (external) return <span className="badge badge-external">외부 스킬</span>;
  return <span className={`badge badge-${badge}`}>{AI_BADGES[badge].label}</span>;
}

export function TypeTags({ work, max = 3 }: { work: Work; max?: number }) {
  const list = [work.primaryType, ...work.types.filter((t) => t !== work.primaryType)].slice(0, max);
  return (
    <>
      {list.map((t) => (
        <span key={t} className={'type-tag' + (t === work.primaryType ? ' primary' : '')} title={t === work.primaryType ? '대표 유형' : undefined}>
          {typeName(t)}
        </span>
      ))}
    </>
  );
}

/** 순위 변동: ▲ 상승 / ▼ 하락 / 신규 / - 변동 없음 */
export function Delta({ delta }: { delta: number | null }) {
  if (delta === null) return <span className="delta delta-new">신규</span>;
  if (delta > 0)
    return (
      <span className="delta delta-up" aria-label={`${delta}계단 상승`}>
        ▲{delta}
      </span>
    );
  if (delta < 0)
    return (
      <span className="delta delta-down" aria-label={`${-delta}계단 하락`}>
        ▼{-delta}
      </span>
    );
  return (
    <span className="delta delta-same" aria-label="변동 없음">
      -
    </span>
  );
}

export function RatingInline({ work }: { work: Work }) {
  const a = avgRating(work);
  return (
    <span className="rating-inline" aria-label={`별점 ${fmtAvg(a)}, 평가 ${work.ratingCount}개`}>
      <span className="star-on">
        <IconStar filled size={15} />
      </span>
      <b>{fmtAvg(a)}</b>
      <span className="muted">({fmtNum(work.ratingCount)})</span>
    </span>
  );
}

export function ViewBar({ value, max, label = '7일 조회' }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.max(3, Math.round((value / max) * 100)) : 0;
  return (
    <div className="viewbar">
      <div className="viewbar-track" aria-hidden="true">
        <div className="viewbar-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="viewbar-label">
        {label} <b>{fmtNum(value)}</b>
      </span>
    </div>
  );
}

const STATUS_LABEL: Record<IdeaStatus, string> = { open: '모집 중', in_progress: '진행 중', done: '완성' };

export function StatusTag({ status }: { status: IdeaStatus }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function KindTag({ kind }: { kind: IdeaKind }) {
  return <span className={`kind kind-${kind}`}>{IDEA_KINDS[kind].label}</span>;
}

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav className="crumbs" aria-label="현재 위치">
      <ol>
        {items.map((c, i) => (
          <li key={i}>
            {c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
