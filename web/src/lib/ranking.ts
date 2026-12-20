/**
 * 트렌딩 계산. DuckDB 의 ranking()/rising() 매크로(server/db/duckdb/0001_init.sql)와 같은 규칙.
 *   점수 = 기간 조회수 x 1 + 기간에 받은 별점 합 x 2
 *   동점 = 조회수 많은 순 -> 먼저 등록된 순 -> id 순
 *   범위 = 'all' | 'work' | 'nonwork' | 'type:<대표 유형>'
 *   변동 = 직전 같은 종류 기간의 순위 - 이번 순위, 직전 기간에 없으면 신규(null)
 *   기간 안에 조회나 별점이 하나라도 있는 작업물만 순위에 들어간다.
 */
import type { Work } from '../data/types';
import { ageDays } from './format';
import { addDays, dayKey, periodEnd, periodStart, prevPeriodStart, todayDate, type PeriodKind } from './period';

export const VIEW_WEIGHT = 1;
export const RATING_WEIGHT = 2;

export const avgRating = (w: Work) => (w.ratingCount ? w.ratingSum / w.ratingCount : 0);

export type Scope = string; // 'all' | 'work' | 'nonwork' | `type:${string}`

/** 외부 스킬 소개(origin = external)는 남이 만든 것이라 랭킹·급상승·신규에서 뺀다. */
const inScope = (w: Work, scope: Scope) =>
  w.origin !== 'external' && (scope === 'all' || w.division === scope || `type:${w.primaryType}` === scope);

interface Agg {
  work: Work;
  views: number;
  ratingCount: number;
  ratingSum: number;
  score: number;
}

function aggregate(works: Work[], from: string, to: string, scope: Scope): Agg[] {
  const out: Agg[] = [];
  for (const w of works) {
    if (!inScope(w, scope)) continue;
    let views = 0;
    let rc = 0;
    let rs = 0;
    let any = false;
    for (const [k, v] of Object.entries(w.viewsByDay)) {
      if (k >= from && k < to) {
        views += v;
        any = true;
      }
    }
    for (const [k, [c, s]] of Object.entries(w.ratingsByDay)) {
      if (k >= from && k < to) {
        rc += c;
        rs += s;
        any = true;
      }
    }
    if (!any) continue;
    out.push({ work: w, views, ratingCount: rc, ratingSum: rs, score: views * VIEW_WEIGHT + rs * RATING_WEIGHT });
  }
  return out.sort(
    (a, b) => b.score - a.score || b.views - a.views || a.work.createdAt.localeCompare(b.work.createdAt) || a.work.id - b.work.id,
  );
}

export interface RankRow extends Agg {
  rank: number;
  prevRank: number | null;
  /** 양수 = 상승, 음수 = 하락, null = 신규 */
  delta: number | null;
}

export function computeRanking(works: Work[], kind: PeriodKind, anchor: Date, scope: Scope = 'all'): RankRow[] {
  const s = dayKey(periodStart(kind, anchor));
  const e = dayKey(periodEnd(kind, anchor));
  const ps = dayKey(prevPeriodStart(kind, anchor));
  const prevRank = new Map(aggregate(works, ps, s, scope).map((a, i) => [a.work.id, i + 1]));
  return aggregate(works, s, e, scope).map((a, i) => {
    const p = prevRank.get(a.work.id) ?? null;
    return { ...a, rank: i + 1, prevRank: p, delta: p === null ? null : p - (i + 1) };
  });
}

export interface RisingRow {
  work: Work;
  today: number;
  usual: number;
  growth: number;
}

/** 급상승: 등록 7일 지난 작업물 중 오늘 조회수가 직전 7일 평균보다 30% 이상 늘고 10회 이상 */
export function computeRising(works: Work[], scope: Scope = 'all', limit = 5): RisingRow[] {
  const t = todayDate();
  const todayK = dayKey(t);
  const weekAgo = dayKey(addDays(t, -7));
  return works
    .filter((w) => inScope(w, scope) && ageDays(w.createdAt) >= 7)
    .map((w) => {
      let prev = 0;
      for (const [k, v] of Object.entries(w.viewsByDay)) if (k >= weekAgo && k < todayK) prev += v;
      const usual = prev / 7;
      const today = w.viewsByDay[todayK] ?? 0;
      return { work: w, today, usual, growth: usual > 0 ? (today - usual) / usual : 0 };
    })
    .filter((r) => r.today >= 10 && r.usual > 0 && r.growth >= 0.3)
    .sort((a, b) => b.growth - a.growth)
    .slice(0, limit);
}

/** 신규: 등록 7일 이내 */
export function computeNew(works: Work[], scope: Scope = 'all', limit = 5): Work[] {
  return works
    .filter((w) => inScope(w, scope) && ageDays(w.createdAt) < 7)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
