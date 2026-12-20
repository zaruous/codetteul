/**
 * 아이디어 상세의 추가 칸: 채택된 답변 상자, 합쳐진 글 안내 띠, 합쳐진 아이디어 목록, 관리자 합치기 칸, 해결됨·합쳐짐 표시.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { acceptedComment, answerLink, canAccept, isSolved, mergeCandidates, mergedInto, mergeIdea, unacceptAnswer, unmergeIdea } from '../data/ideaExtras';
import { empathyCount, showToast, useAppState, userById } from '../data/store';
import type { Idea } from '../data/types';
import { fmtDate, fmtNum, timeAgo } from '../lib/format';
import { IconCheck, IconExternal, IconLayers } from './Icons';
import { PersonLink } from './PersonLink';
import '../styles/idea-extras.css';

/** 목록·보드 카드에 붙이는 작은 표시 */
export function SolvedTag({ idea }: { idea: Idea }) {
  const s = useAppState();
  if (!isSolved(s, idea)) return null;
  return (
    <span className="solved-tag">
      <IconCheck size={12} />
      해결됨
    </span>
  );
}

/** 사람 페이지 등 공개 목록 밖에서 보일 때 */
export function MergedTag({ idea }: { idea: Idea }) {
  if (!idea.merge) return null;
  return <span className="type-tag merged-tag">합쳐짐</span>;
}

/** 본문 아래: 채택된 "이미 있어요" 답변 */
export function AcceptedAnswerBox({ idea }: { idea: Idea }) {
  const s = useAppState();
  const c = acceptedComment(s, idea);
  if (idea.kind !== 'request' || !c || !idea.answer) return null;
  const link = answerLink(s, c.body);
  const picker = idea.answer.by === idea.authorId ? '글쓴이가' : '관리자가';
  const undo = () => {
    const err = unacceptAnswer(idea.id);
    showToast(err ?? '해결 답변 선택을 취소했어요');
  };
  return (
    <section className="answer-box" aria-labelledby="answer-box-title">
      <div className="answer-box-head">
        <IconCheck size={18} />
        <h2 id="answer-box-title">해결됐어요</h2>
        <span className="muted">
          {picker} 고른 답변 · {timeAgo(idea.answer.at)}
        </span>
      </div>
      <p className="answer-box-body">{c.body}</p>
      <div className="answer-box-foot">
        <PersonLink id={c.authorId} strong team />
        <a href={`#comment-${c.id}`} className="answer-box-jump">
          댓글로 가기
        </a>
        {canAccept(s, idea) && (
          <button type="button" className="btn btn-ghost btn-compact" onClick={undo}>
            채택 취소
          </button>
        )}
      </div>
      {link &&
        (link.internal ? (
          <Link to={link.to} className="answer-box-link">
            {link.label}
          </Link>
        ) : (
          <a href={link.to} className="answer-box-link" target="_blank" rel="noreferrer noopener">
            {link.label}
            <IconExternal size={14} />
            <span className="sr-only">(새 창)</span>
          </a>
        ))}
    </section>
  );
}

/** 합쳐진 글 맨 위 안내 띠. 관리자는 여기서 되돌린다 */
export function MergedBanner({ idea }: { idea: Idea }) {
  const s = useAppState();
  if (!idea.merge) return null;
  const into = s.ideas.find((i) => i.id === idea.merge!.into);
  const undo = () => {
    if (!window.confirm('합치기를 되돌릴까요? 옮겼던 공감도 원래대로 돌아가요.')) return;
    const err = unmergeIdea(idea.id);
    showToast(err ?? '합치기를 되돌렸어요');
  };
  return (
    <section className="merged-banner" aria-labelledby="merged-banner-title">
      <div className="merged-banner-head">
        <IconLayers size={20} />
        <h2 id="merged-banner-title">
          이 아이디어는 {into ? <Link to={`/ideas/${into.id}`}>{into.title}</Link> : '다른 아이디어'}(으)로 합쳐졌어요
        </h2>
      </div>
      <p className="merged-banner-sub">
        비슷한 아이디어라 한곳에서 이야기하도록 합쳤어요. 공감은 남는 글로 옮겨졌고, 이 글은 목록·검색에서 빠져요.
      </p>
      <p className="muted merged-banner-meta">
        {userById(s, idea.merge.by).name} · {fmtDate(idea.merge.at)}
      </p>
      {s.admin && (
        <div>
          <button type="button" className="btn btn-compact" onClick={undo}>
            합치기 되돌리기
          </button>
        </div>
      )}
    </section>
  );
}

/** 남는 글: 이 글로 합쳐진 아이디어들 */
export function MergedFromList({ idea }: { idea: Idea }) {
  const s = useAppState();
  const list = mergedInto(s, idea.id);
  if (!list.length) return null;
  return (
    <section className="merged-from" aria-label="합쳐진 아이디어">
      <p className="merged-from-head">
        <IconLayers size={16} />
        합쳐진 아이디어 {fmtNum(list.length)}개
      </p>
      <ul>
        {list.map((i) => (
          <li key={i.id}>
            <Link to={`/ideas/${i.id}`}>{i.title}</Link>
            <span className="muted"> · {userById(s, i.authorId).name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 관리자: 이 글을 다른 아이디어로 합친다(번호나 제목으로 찾기) */
export function AdminMergeCard({ idea }: { idea: Idea }) {
  const s = useAppState();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const candidates = useMemo(() => {
    const words = q.trim().replace(/^#/, '').toLowerCase();
    const all = mergeCandidates(s, idea);
    if (!words) return [];
    return all.filter((i) => String(i.id) === words || i.title.toLowerCase().includes(words)).slice(0, 6);
  }, [s, idea, q]);
  if (!s.admin || idea.merge || idea.mod) return null;
  const blocked = mergedInto(s, idea.id).length > 0;
  const target = pick ? s.ideas.find((i) => i.id === pick) : undefined;

  const submit = () => {
    if (!target) return;
    if (!window.confirm(`"${idea.title}"을(를) "${target.title}"(으)로 합칠까요? 글쓴이에게 알림이 가요.`)) return;
    const e = mergeIdea(idea.id, target.id);
    if (e) setErr(e);
    else showToast('아이디어를 합쳤어요');
  };

  return (
    <div className="side-card merge-card">
      <h2 className="side-title">중복 합치기</h2>
      {blocked ? (
        <p className="muted">다른 글이 이 글로 합쳐져 있어요. 이 글을 또 합치려면 그 합치기를 먼저 되돌려 주세요.</p>
      ) : (
        <>
          <p className="muted">같은 내용의 아이디어가 있으면 그쪽으로 합쳐요. 공감은 옮겨지고 되돌릴 수 있어요.</p>
          <label htmlFor="merge-q" className="hint">
            남길 아이디어 번호나 제목
          </label>
          <input
            id="merge-q"
            className="input"
            value={q}
            placeholder="예: 1 또는 회의록"
            onChange={(e) => {
              setQ(e.target.value);
              setPick(null);
              setErr('');
            }}
          />
          {q.trim() && candidates.length === 0 && <p className="muted">맞는 아이디어가 없어요.</p>}
          {candidates.length > 0 && (
            <fieldset className="merge-options">
              <legend className="sr-only">남길 아이디어</legend>
              {candidates.map((i) => (
                <label key={i.id} className={'merge-option' + (pick === i.id ? ' on' : '')}>
                  <input type="radio" name="merge-target" checked={pick === i.id} onChange={() => setPick(i.id)} />
                  <span>
                    <span className="muted">#{i.id}</span> {i.title}
                    <small className="muted"> · 공감 {fmtNum(empathyCount(i))}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {err && (
            <p className="field-error" role="alert">
              {err}
            </p>
          )}
          <button type="button" className="btn" disabled={!target} onClick={submit}>
            이 아이디어로 합치기
          </button>
        </>
      )}
    </div>
  );
}
