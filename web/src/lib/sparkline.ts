/**
 * 트렌딩 순위 행의 "조회 흐름" 작은 선 그래프용 값.
 * 보고 있는 기간(anchor 가 든 기간)을 마지막 칸으로, 같은 종류 기간을 거슬러 N칸 모은다.
 *   일간 14일, 주간 8주, 월간 12개월, 연간 5년
 * 값은 각 칸의 조회수 합(viewsByDay 기준, 사람당 하루 1회 센 숫자).
 */
import type { Work } from '../data/types';
import { addDays, dayKey, periodEnd, periodStart, type PeriodKind } from './period';

export const SPARK_BUCKETS: Record<PeriodKind, { n: number; unit: string }> = {
  day: { n: 14, unit: '14일' },
  week: { n: 8, unit: '8주' },
  month: { n: 12, unit: '12개월' },
  year: { n: 5, unit: '5년' },
};

/** 칸 경계: [시작, 끝) 날짜 키 N쌍(오래된 것 → 보고 있는 기간) */
export function sparkRanges(kind: PeriodKind, anchor: Date): [string, string][] {
  const out: [string, string][] = [];
  let s = periodStart(kind, anchor);
  for (let i = 0; i < SPARK_BUCKETS[kind].n; i++) {
    out.unshift([dayKey(s), dayKey(periodEnd(kind, s))]);
    s = periodStart(kind, addDays(s, -1));
  }
  return out;
}

export function sparkValues(work: Work, ranges: [string, string][]): number[] {
  const vals = ranges.map(() => 0);
  const lo = ranges[0][0];
  const hi = ranges[ranges.length - 1][1];
  for (const [k, v] of Object.entries(work.viewsByDay)) {
    if (k < lo || k >= hi) continue;
    // 칸 수가 적어(최대 14) 앞에서부터 찾는다
    const i = ranges.findIndex(([a, b]) => k >= a && k < b);
    if (i >= 0) vals[i] += v;
  }
  return vals;
}

/** 앞 절반과 뒤 절반 평균을 비교한 흐름 한 단어 */
export function sparkTrend(vals: number[]): '늘고 있어요' | '줄고 있어요' | '비슷해요' {
  const h = Math.floor(vals.length / 2);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const before = avg(vals.slice(0, h));
  const after = avg(vals.slice(vals.length - h));
  if (after > before * 1.15 && after - before >= 1) return '늘고 있어요';
  if (after < before * 0.85 && before - after >= 1) return '줄고 있어요';
  return '비슷해요';
}
