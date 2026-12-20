import { SPARK_BUCKETS, sparkTrend } from '../lib/sparkline';
import type { PeriodKind } from '../lib/period';
import '../styles/sparkline.css';

const W = 72;
const H = 24;
const PAD = 2;

/**
 * 조회 흐름 작은 선 그래프. 그림은 꾸밈(aria-hidden)이고, 화면 읽기용으로 흐름 한 줄만 남긴다.
 * 마지막 점(보고 있는 기간)은 점으로 표시한다.
 */
export function Sparkline({ values, kind }: { values: number[]; kind: PeriodKind }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const step = (W - PAD * 2) / (values.length - 1);
  const pts = values.map((v, i) => [PAD + i * step, H - PAD - (v / max) * (H - PAD * 2)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)} ${H - PAD} L${PAD} ${H - PAD} Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <span className="sparkline">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <path className="sparkline-area" d={area} />
        <path className="sparkline-line" d={line} />
        <circle className="sparkline-dot" cx={lx} cy={ly} r={2.2} />
      </svg>
      <span className="sr-only">
        최근 {SPARK_BUCKETS[kind].unit} 조회 흐름: {sparkTrend(values)}.
      </span>
    </span>
  );
}
