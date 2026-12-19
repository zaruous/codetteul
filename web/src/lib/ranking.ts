/**
 * 트렌딩 계산. 서버의 ranking.rs 와 같은 규칙을 쓴다.
 * 점수 = 최근 7일 조회수 + 평균 별점 x 평가 수 x 2
 * 순위 변동 = 어제 기준(1~7일 전 조회수) 순위 - 오늘 순위. 어제 순위에 없으면 "신규".
 */
import type { Work } from '../data/types';
import { ageDays } from './format';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export const avgRating = (w: Work) => (w.ratingCount ? w.ratingSum / w.ratingCount : 0);
export const views7 = (w: Work) => sum(w.viewsDaily.slice(0, 7));
const scoreOf = (views: number, w: Work) => views + avgRating(w) * w.ratingCount * 2;

export interface RankRow {
  work: Work;
  rank: number;
  prevRank: number | null;
  /** 양수 = 상승, 음수 = 하락, null = 신규 */
  delta: number | null;
  views7: number;
  score: number;
}

/** primaryType 을 주면 대표 유형 기준 유형별 랭킹 */
export function computeRanking(works: Work[], primaryType?: string): RankRow[] {
  const pool = primaryType ? works.filter((w) => w.primaryType === primaryType) : works;

  const prev = pool
    .filter((w) => ageDays(w.createdAt) >= 1)
    .map((w) => ({ id: w.id, s: scoreOf(sum(w.viewsDaily.slice(1, 8)), w) }))
    .sort((a, b) => b.s - a.s);
  const prevRank = new Map(prev.map((p, i) => [p.id, i + 1]));

  return pool
    .map((w) => {
      const v = views7(w);
      return { work: w, views7: v, score: scoreOf(v, w) };
    })
    .sort((a, b) => b.score - a.score || b.views7 - a.views7)
    .map((r, i) => {
      const p = prevRank.get(r.work.id) ?? null;
      return { ...r, rank: i + 1, prevRank: p, delta: p === null ? null : p - (i + 1) };
    });
}

export interface RisingRow {
  work: Work;
  today: number;
  usual: number;
  growth: number;
}

/** 급상승: 등록 7일이 지난 작업물 중 오늘 조회수가 최근 7일 평균보다 크게 늘어난 것 */
export function computeRising(works: Work[], limit = 5): RisingRow[] {
  return works
    .filter((w) => ageDays(w.createdAt) >= 7)
    .map((w) => {
      const usual = sum(w.viewsDaily.slice(1, 8)) / 7;
      const today = w.viewsDaily[0];
      return { work: w, today, usual, growth: usual > 0 ? (today - usual) / usual : 0 };
    })
    .filter((r) => r.today >= 10 && r.growth >= 0.3)
    .sort((a, b) => b.growth - a.growth)
    .slice(0, limit);
}

/** 신규: 등록 7일 이내 */
export function computeNew(works: Work[], limit = 5): Work[] {
  return works
    .filter((w) => ageDays(w.createdAt) < 7)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
