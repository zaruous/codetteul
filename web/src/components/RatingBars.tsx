import type { Work } from '../data/types';
import { fmtNum } from '../lib/format';
import '../styles/detail-extra.css';

/** 점수별 사람 수 [1점 … 5점]. 작업물에 저장된 점수별 개수(ratingDist)를 그대로 쓴다. */
export function ratingDistribution(work: Work): number[] {
  return work.ratingDist ? [...work.ratingDist] : [0, 0, 0, 0, 0];
}

/** 평가가 5개 이상일 때만 보여 준다 */
export function RatingBars({ work }: { work: Work }) {
  if (work.ratingCount < 5) return null;
  const dist = ratingDistribution(work);
  const total = dist.reduce((a, b) => a + b, 0) || 1;
  return (
    <ul className="rating-bars" aria-label="점수별 평가 수">
      {[5, 4, 3, 2, 1].map((score) => {
        const n = dist[score - 1];
        const pct = Math.round((n / total) * 100);
        return (
          <li key={score} className="rating-bar-row">
            <span className="rating-bar-label" aria-hidden="true">
              {score}점
            </span>
            <span className="rating-bar-track" aria-hidden="true">
              <span className="rating-bar-fill" style={{ width: `${pct}%` }} />
            </span>
            <span className="rating-bar-count" aria-hidden="true">
              {fmtNum(n)}
            </span>
            <span className="sr-only">
              {score}점 {fmtNum(n)}명 ({pct}%)
            </span>
          </li>
        );
      })}
    </ul>
  );
}
