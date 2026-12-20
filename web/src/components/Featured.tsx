import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURED_MAX, FEATURED_NOTE_MAX, featureWork, featuredThisWeek, unfeatureWork, useFeaturedPicks } from '../data/featured';
import { showToast, useAppState, userById } from '../data/store';
import type { Work } from '../data/types';
import { WorkCard } from './WorkCard';
import '../styles/featured.css';

/** 트렌딩: 이번 주 이주의 작업물(관리자가 고른 것이 있을 때만) */
export function FeaturedSection() {
  const s = useAppState();
  const picks = useFeaturedPicks();
  const list = featuredThisWeek(s, picks);
  if (!list.length) return null;
  return (
    <section className="panel featured" aria-labelledby="featured-h">
      <div className="panel-head">
        <h2 id="featured-h">이주의 작업물</h2>
        <span className="muted">관리자가 이번 주에 골랐어요</span>
      </div>
      <ul className="featured-grid">
        {list.map(({ pick, work }) => (
          <li key={work.id} className="featured-item">
            <WorkCard work={work} />
            {pick.note && <p className="featured-note">{pick.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 작업물 상세 오른쪽 열: 관리자만 보는 "이주의 작업물로 고르기/빼기" */
export function AdminFeatureCard({ work }: { work: Work }) {
  const s = useAppState();
  const picks = useFeaturedPicks();
  const uid = useId();
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!s.admin || work.mod || work.origin === 'external') return null;

  const list = featuredThisWeek(s, picks);
  const mine = list.find((x) => x.work.id === work.id);
  const full = !mine && list.length >= FEATURED_MAX;

  const pick = () => {
    const e = featureWork(work.id, note);
    setErr(e);
    if (!e) {
      setNote('');
      showToast('이주의 작업물로 골랐어요');
    }
  };
  const drop = () => {
    const e = unfeatureWork(work.id);
    setErr(e);
    if (!e) showToast('이주의 작업물에서 뺐어요');
  };

  return (
    <div className="side-card feature-admin-card">
      <h2 className="side-title">이주의 작업물</h2>
      <p className="muted">
        이번 주 {list.length}/{FEATURED_MAX}개 골랐어요. 트렌딩 화면에 이번 주 동안 보여요.
      </p>
      {mine ? (
        <>
          <p className="feature-admin-state">
            이번 주 작업물로 골랐어요 · {userById(s, mine.pick.by).name}
            {mine.pick.note && <span className="feature-admin-note">{mine.pick.note}</span>}
          </p>
          <button type="button" className="btn" onClick={drop}>
            이주의 작업물에서 빼기
          </button>
        </>
      ) : full ? (
        <>
          <p className="warn-line" role="status">
            이번 주에는 이미 {FEATURED_MAX}개를 골랐어요. 하나를 뺀 뒤 고를 수 있어요.
          </p>
          <ul className="feature-admin-list">
            {list.map(({ work: w }) => (
              <li key={w.id}>
                <Link to={`/works/${w.id}`}>{w.title}</Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <label className="feature-admin-field" htmlFor={`${uid}-note`}>
            고른 이유 <span className="muted">(선택, {FEATURED_NOTE_MAX}자까지)</span>
          </label>
          <input
            id={`${uid}-note`}
            className="input"
            value={note}
            maxLength={FEATURED_NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            placeholder="예: 리뷰 대기를 절반으로 줄인 사례"
          />
          <button type="button" className="btn btn-primary" onClick={pick}>
            이주의 작업물로 고르기
          </button>
        </>
      )}
      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
