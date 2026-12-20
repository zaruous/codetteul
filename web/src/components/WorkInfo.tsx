import type { ReactNode } from 'react';
import type { Work } from '../data/types';
import { fmtDate } from '../lib/format';
import '../styles/detail-extra.css';

/** 오른쪽 열 정보 칸: 값이 있는 줄만 보여 준다 */
export function WorkInfo({ work }: { work: Work }) {
  const rows: { label: string; value: ReactNode }[] = [];
  if (work.skill?.version) rows.push({ label: '버전', value: work.skill.version });
  rows.push({ label: '마지막 수정', value: <time dateTime={work.updatedAt ?? work.createdAt}>{fmtDate(work.updatedAt ?? work.createdAt)}</time> });
  rows.push({ label: '올린 날', value: <time dateTime={work.createdAt}>{fmtDate(work.createdAt)}</time> });
  if (work.skill?.license) rows.push({ label: '라이선스', value: work.skill.license });
  if (work.gitlabUrl)
    rows.push({
      label: '저장소',
      value: (
        <a className="info-link" href={work.gitlabUrl} target="_blank" rel="noopener noreferrer">
          {repoShort(work.gitlabUrl)}
          <IconOut />
          <span className="sr-only">(새 창)</span>
        </a>
      ),
    });

  return (
    <section className="side-card work-info" aria-labelledby="info-h">
      <h2 id="info-h" className="side-title">
        정보
      </h2>
      <dl className="info-list">
        {rows.map((r) => (
          <div key={r.label} className="info-row">
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function IconOut() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

/** 저장소 주소를 짧게: 호스트/경로 (https:// 와 끝의 .git 은 뺀다) */
function repoShort(url: string) {
  try {
    const u = new URL(url);
    return (u.hostname + u.pathname).replace(/\.git$/, '').replace(/\/$/, '');
  } catch {
    return url;
  }
}
