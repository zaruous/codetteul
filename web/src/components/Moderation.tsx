import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  editedSinceDecision,
  hidePost,
  keepHidden,
  requestReview,
  restorePost,
  showToast,
  useAppState,
  userById,
  type PostKind,
} from '../data/store';
import type { Idea, ModEvent, ModReason, Work } from '../data/types';
import { fmtDate, timeAgo } from '../lib/format';
import { MOD_ACTIONS, MOD_REASON_ORDER, MOD_REASONS } from '../lib/moderation';
import { IconAlert } from './Icons';
import '../styles/moderation.css';

type Post = Work | Idea;
const postPath = (kind: PostKind, id: number) => `/${kind === 'work' ? 'works' : 'ideas'}/${id}`;
/** 받침에 맞춘 '을/를' */
const nounObj = (kind: PostKind) => (kind === 'work' ? '작업물을' : '아이디어를');

/* ---------- 대화상자 틀 ---------- */

export function ModalShell({ title, desc, onClose, children }: { title: string; desc?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, textarea, button')?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('keydown', k);
      if (before?.isConnected) before.focus();
    };
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal mod-dialog" role="dialog" aria-modal="true" aria-labelledby="mod-dialog-title" ref={ref}>
        <h2 id="mod-dialog-title" className="mod-dialog-title">
          {title}
        </h2>
        {desc && <p className="muted mod-dialog-desc">{desc}</p>}
        {children}
      </div>
    </div>
  );
}

/** 글 칸 + 오류 + 확인/취소 */
function NoteForm({
  label,
  hint,
  placeholder,
  required,
  confirm,
  danger,
  onSubmit,
  onCancel,
  children,
}: {
  label: string;
  hint?: string;
  placeholder?: string;
  required: boolean;
  confirm: string;
  danger?: boolean;
  onSubmit: (note: string) => string | null;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  return (
    <form
      className="mod-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (required && note.trim().length < 5) return setErr(`${label}을 5자 이상 적어 주세요.`);
        const r = onSubmit(note);
        if (r) setErr(r);
      }}
    >
      {children}
      <label className="lbl" htmlFor="mod-note">
        {label} {required ? <span className="req">필수</span> : <span className="muted">(선택)</span>}
      </label>
      {hint && (
        <p className="hint" id="mod-note-hint">
          {hint}
        </p>
      )}
      <textarea
        id="mod-note"
        className="input"
        rows={4}
        maxLength={500}
        value={note}
        placeholder={placeholder}
        aria-invalid={!!err || undefined}
        aria-describedby={[hint && 'mod-note-hint', err && 'mod-note-err'].filter(Boolean).join(' ') || undefined}
        onChange={(e) => {
          setNote(e.target.value);
          setErr('');
        }}
      />
      {err && (
        <p className="field-error" id="mod-note-err" role="alert">
          <IconAlert size={15} />
          {err}
        </p>
      )}
      <div className="form-actions mod-form-actions">
        <button type="button" className="btn" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className={'btn ' + (danger ? 'btn-danger' : 'btn-primary')}>
          {confirm}
        </button>
      </div>
    </form>
  );
}

/* ---------- 관리자: 비공개로 바꾸기 ---------- */

export function HideDialog({ kind, post, onClose }: { kind: PostKind; post: Post; onClose: () => void }) {
  const [reason, setReason] = useState<ModReason>('off_topic');
  return (
    <ModalShell
      title={`이 ${nounObj(kind)} 비공개로 바꿀까요?`}
      desc="작성자와 관리자만 볼 수 있게 되고 목록·트렌딩·검색에서 빠져요. 작성자는 사유를 보고 고친 뒤 재검토를 요청할 수 있어요."
      onClose={onClose}
    >
      <NoteForm
        label="사유 설명"
        hint="작성자가 무엇을 고치면 되는지 알 수 있게 구체적으로 적어 주세요. 작성자에게 그대로 보여요."
        placeholder="예: 본문 3번째 캡처에 사내 서버 주소가 보여요. 가린 뒤 다시 요청해 주세요."
        required
        confirm="비공개로 바꾸기"
        danger
        onCancel={onClose}
        onSubmit={(note) => {
          const r = hidePost(kind, post.id, reason, note);
          if (!r) {
            showToast(`${nounObj(kind)} 비공개로 바꿨어요`);
            onClose();
          }
          return r;
        }}
      >
        <fieldset className="mod-reasons">
          <legend className="lbl">
            사유 <span className="req">필수</span>
          </legend>
          {MOD_REASON_ORDER.map((r) => (
            <label key={r} className={'mod-reason' + (reason === r ? ' active' : '')}>
              <input type="radio" name="mod-reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
              <span>
                <strong>{MOD_REASONS[r].label}</strong>
                <span className="muted">{MOD_REASONS[r].desc}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </NoteForm>
    </ModalShell>
  );
}

/** 관리자: 다시 공개 / 비공개 유지 */
export function DecisionDialog({ kind, post, mode, onClose }: { kind: PostKind; post: Post; mode: 'restore' | 'keep'; onClose: () => void }) {
  const restore = mode === 'restore';
  return (
    <ModalShell
      title={restore ? `이 ${nounObj(kind)} 다시 공개할까요?` : '비공개를 유지할까요?'}
      desc={restore ? '모든 사람이 다시 볼 수 있고 목록·트렌딩·검색에 돌아와요. 작성자에게 알림이 가요.' : '작성자에게 답변과 함께 알림이 가요. 작성자는 다시 고친 뒤 재검토를 요청할 수 있어요.'}
      onClose={onClose}
    >
      <NoteForm
        label={restore ? '메모' : '관리자 답변'}
        hint={restore ? '처리 기록에 남아요.' : '무엇을 더 고쳐야 하는지 적어 주세요. 작성자에게 그대로 보여요.'}
        required={!restore}
        confirm={restore ? '다시 공개' : '비공개 유지'}
        danger={!restore}
        onCancel={onClose}
        onSubmit={(note) => {
          const r = restore ? restorePost(kind, post.id, note) : keepHidden(kind, post.id, note);
          if (!r) {
            showToast(restore ? '다시 공개했어요' : '비공개를 유지했어요');
            onClose();
          }
          return r;
        }}
      />
    </ModalShell>
  );
}

/** 작성자: 재검토 요청 */
function RequestDialog({ kind, post, onClose }: { kind: PostKind; post: Post; onClose: () => void }) {
  return (
    <ModalShell title="재검토를 요청할까요?" desc="관리자가 고친 내용을 확인하고 다시 공개할지 정해요. 결과는 알림으로 알려 드려요." onClose={onClose}>
      <NoteForm
        label="고친 내용"
        hint="관리자가 사유와 비교해 볼 수 있게 무엇을 어떻게 고쳤는지 적어 주세요."
        placeholder="예: 서버 주소가 보이던 캡처를 지우고, 본문 예시 주소를 example.com 으로 바꿨어요."
        required
        confirm="재검토 요청"
        onCancel={onClose}
        onSubmit={(note) => {
          const r = requestReview(kind, post.id, note);
          if (!r) {
            showToast('재검토를 요청했어요');
            onClose();
          }
          return r;
        }}
      />
    </ModalShell>
  );
}

/* ---------- 상세 화면 위 안내 띠 ---------- */

/** 비공개 글을 작성자나 관리자가 볼 때 상세 화면 맨 위에 보여 준다 */
export function ModBanner({ kind, post }: { kind: PostKind; post: Post }) {
  const s = useAppState();
  const [dialog, setDialog] = useState<'request' | 'restore' | 'keep' | null>(null);
  const m = post.mod;
  if (!m) return null;
  const mine = post.authorId === s.me;
  const edited = editedSinceDecision(m);
  const review = m.status === 'review';

  return (
    <section className={'mod-banner' + (review ? ' review' : '')} aria-labelledby="mod-banner-title">
      <div className="mod-banner-head">
        <IconAlert size={20} />
        <h2 id="mod-banner-title">
          {review ? '재검토를 기다리는 비공개 글이에요' : `관리자가 이 ${nounObj(kind)} 비공개로 바꿨어요`}
        </h2>
      </div>
      <p className="mod-banner-sub">작성자와 관리자만 볼 수 있어요. 목록·트렌딩·검색에서는 빠져 있어요.</p>
      <dl className="mod-facts">
        <div>
          <dt>사유</dt>
          <dd>
            <strong>{MOD_REASONS[m.reason].label}</strong> — {m.note}
          </dd>
        </div>
        <div>
          <dt>비공개 시각</dt>
          <dd>
            <time dateTime={m.hiddenAt}>{fmtDate(m.hiddenAt)}</time>
          </dd>
        </div>
        {m.reply && (
          <div>
            <dt>관리자 답변</dt>
            <dd>{m.reply}</dd>
          </div>
        )}
        {m.request && (
          <div>
            <dt>재검토 요청</dt>
            <dd>
              {m.request.note} <span className="muted">· {timeAgo(m.request.at)}</span>
            </dd>
          </div>
        )}
      </dl>

      <div className="mod-actions">
        {mine && !review && (
          <>
            <Link to={`${postPath(kind, post.id)}/edit`} className={'btn' + (edited ? '' : ' btn-primary')}>
              {edited ? '다시 고치기' : '수정하기'}
            </Link>
            <button type="button" className={'btn' + (edited ? ' btn-primary' : '')} disabled={!edited} aria-describedby={edited ? undefined : 'mod-need-edit'} onClick={() => setDialog('request')}>
              재검토 요청
            </button>
            {!edited && (
              <span className="muted mod-need" id="mod-need-edit">
                사유에 맞게 먼저 고쳐야 요청할 수 있어요.
              </span>
            )}
          </>
        )}
        {mine && review && !s.admin && <span className="muted">관리자가 확인하면 알림으로 알려 드려요. 기다리는 동안은 고칠 수 없어요.</span>}
        {s.admin && (
          <>
            <button type="button" className="btn btn-primary" onClick={() => setDialog('restore')}>
              다시 공개
            </button>
            <button type="button" className="btn" onClick={() => setDialog('keep')}>
              비공개 유지
            </button>
          </>
        )}
      </div>

      <ModHistory post={post} />

      {dialog === 'request' && <RequestDialog kind={kind} post={post} onClose={() => setDialog(null)} />}
      {(dialog === 'restore' || dialog === 'keep') && <DecisionDialog kind={kind} post={post} mode={dialog} onClose={() => setDialog(null)} />}
    </section>
  );
}

/** 처리 기록(접어 둠) */
export function ModHistory({ post, open = false }: { post: Post; open?: boolean }) {
  const s = useAppState();
  const log = post.modLog ?? [];
  if (!log.length) return null;
  return (
    <details className="mod-history" open={open}>
      <summary>처리 기록 {log.length}건</summary>
      <ol>
        {[...log].reverse().map((e: ModEvent, i) => (
          <li key={i}>
            <time dateTime={e.at}>{fmtDate(e.at)}</time>
            <strong>{MOD_ACTIONS[e.action]}</strong>
            <span className="muted">{userById(s, e.by).name}</span>
            {e.reason && <span className="type-tag">{MOD_REASONS[e.reason].label}</span>}
            {e.note && <p>{e.note}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}

/* ---------- 관리자: 공개 글의 비공개 버튼 ---------- */

export function AdminHideCard({ kind, post }: { kind: PostKind; post: Post }) {
  const s = useAppState();
  const [open, setOpen] = useState(false);
  if (!s.admin || post.mod) return null;
  return (
    <div className="side-card mod-admin-card">
      <h2 className="side-title">관리자</h2>
      <p className="muted">취지에 맞지 않거나 문제가 있는 글이면 다른 사람에게 보이지 않게 할 수 있어요.</p>
      <button type="button" className="btn btn-danger-ghost" onClick={() => setOpen(true)}>
        비공개로 바꾸기
      </button>
      {(post.modLog?.length ?? 0) > 0 && <ModHistory post={post} />}
      {open && <HideDialog kind={kind} post={post} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** 볼 수 없는 비공개 글 */
export function HiddenPostNotice({ kind }: { kind: PostKind }) {
  return (
    <div className="empty mod-hidden-page">
      <IconAlert size={28} />
      <h1>볼 수 없는 {kind === 'work' ? '작업물이에요' : '아이디어예요'}</h1>
      <p className="muted">관리자가 비공개로 바꾼 글이에요. 작성자가 고친 뒤 다시 공개될 수 있어요.</p>
      <Link to={kind === 'work' ? '/' : '/ideas'} className="btn btn-primary">
        {kind === 'work' ? '트렌딩으로' : '아이디어 목록으로'}
      </Link>
    </div>
  );
}

/** 카드·목록에 붙이는 "비공개" 표시 */
export function HiddenTag({ post }: { post: Post }) {
  if (!post.mod) return null;
  return <span className="type-tag mod-tag">{post.mod.status === 'review' ? '비공개 · 재검토 중' : '비공개'}</span>;
}
