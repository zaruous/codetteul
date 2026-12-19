/**
 * 랭킹 기간 계산(한국 날짜 기준). 서버/DuckDB 의 period_start/period_end 매크로와 같은 규칙.
 *   day   = 그날
 *   week  = ISO 주(월요일 시작)
 *   month = 1일 시작
 *   year  = 1월 1일 시작
 */
export type PeriodKind = 'day' | 'week' | 'month' | 'year';

export const PERIODS: { key: PeriodKind; label: string; prev: string; views: string; current: string }[] = [
  { key: 'day', label: '일간', prev: '어제와', views: '일 조회', current: '오늘' },
  { key: 'week', label: '주간', prev: '지난주와', views: '주간 조회', current: '이번 주' },
  { key: 'month', label: '월간', prev: '지난달과', views: '월간 조회', current: '이번 달' },
  { key: 'year', label: '연간', prev: '작년과', views: '연간 조회', current: '올해' },
];

export const periodInfo = (k: PeriodKind) => PERIODS.find((p) => p.key === k)!;
export const isPeriodKind = (v: string | null): v is PeriodKind => PERIODS.some((p) => p.key === v);

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayDate = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};
export function parseDay(k: string | null): Date | null {
  if (!k || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return null;
  const [y, m, d] = k.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function periodStart(kind: PeriodKind, d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  switch (kind) {
    case 'day':
      return x;
    case 'week':
      return addDays(x, -((x.getDay() + 6) % 7));
    case 'month':
      return new Date(x.getFullYear(), x.getMonth(), 1);
    case 'year':
      return new Date(x.getFullYear(), 0, 1);
  }
}

export function periodEnd(kind: PeriodKind, d: Date): Date {
  const s = periodStart(kind, d);
  switch (kind) {
    case 'day':
      return addDays(s, 1);
    case 'week':
      return addDays(s, 7);
    case 'month':
      return new Date(s.getFullYear(), s.getMonth() + 1, 1);
    case 'year':
      return new Date(s.getFullYear() + 1, 0, 1);
  }
}

export const prevPeriodStart = (kind: PeriodKind, d: Date) => periodStart(kind, addDays(periodStart(kind, d), -1));

export const isCurrentPeriod = (kind: PeriodKind, d: Date, today = todayDate()) =>
  dayKey(periodStart(kind, d)) === dayKey(periodStart(kind, today));

const WD = ['일', '월', '화', '수', '목', '금', '토'];

export function periodLabel(kind: PeriodKind, d: Date): string {
  const s = periodStart(kind, d);
  switch (kind) {
    case 'day':
      return `${s.getFullYear()}년 ${s.getMonth() + 1}월 ${s.getDate()}일 (${WD[s.getDay()]})`;
    case 'week': {
      const e = addDays(s, 6);
      const ey = e.getFullYear() !== s.getFullYear() ? `${e.getFullYear()}년 ` : '';
      return `${s.getFullYear()}년 ${s.getMonth() + 1}월 ${s.getDate()}일 ~ ${ey}${e.getMonth() + 1}월 ${e.getDate()}일`;
    }
    case 'month':
      return `${s.getFullYear()}년 ${s.getMonth() + 1}월`;
    case 'year':
      return `${s.getFullYear()}년`;
  }
}
