import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Breadcrumb } from '../components/Bits';
import { describedBy, errId, ErrorSummary, FieldError, type FieldErr } from '../components/ErrorSummary';
import { useLeaveGuard } from '../components/LeaveGuard';
import { MarkdownEditor } from '../components/Markdown';
import { editHiddenPost, showToast, useAppState, type PostKind } from '../data/store';
import { MOD_REASONS } from '../lib/moderation';
import { scanSensitive } from '../lib/sensitive';
import { CaptureZone, LiveWarning } from './ComposePage';
import NotFoundPage from './NotFoundPage';
import '../styles/compose.css';
import '../styles/moderation.css';

/**
 * 비공개된 글 고치기(작성자만). 관리자 사유에 맞게 고친 뒤 상세 화면에서 재검토를 요청한다.
 * 공개 글의 일반 수정은 아직 없다(04_기능_규칙 10절).
 */
export default function EditPostPage({ kind }: { kind: PostKind }) {
  const s = useAppState();
  const nav = useNavigate();
  const { id } = useParams();
  const pid = Number(id);
  const post = kind === 'work' ? s.works.find((w) => w.id === pid) : s.ideas.find((i) => i.id === pid);
  const work = kind === 'work' ? s.works.find((w) => w.id === pid) : undefined;

  const initial = useMemo(
    () => ({
      title: post?.title ?? '',
      bodyMd: post?.bodyMd ?? '',
      prompts: work?.prompts ?? '',
      gitlabUrl: work?.gitlabUrl ?? '',
      images: work?.images ?? [],
    }),
    // 처음 연 내용 기준으로만 바뀜 여부를 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pid, kind],
  );
  const [f, setF] = useState(initial);
  const [tried, setTried] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const [saved, setSaved] = useState(false);
  const dirty = !saved && JSON.stringify(f) !== JSON.stringify(initial);
  const { guard, dialog } = useLeaveGuard(dirty);

  const live = useMemo(
    () =>
      scanSensitive([
        { name: '제목', text: f.title },
        { name: '본문', text: f.bodyMd },
        ...(kind === 'work' ? [{ name: '프롬프트', text: f.prompts }, { name: '저장소 링크', text: f.gitlabUrl }] : []),
      ]),
    [f, kind],
  );

  if (!post) return <NotFoundPage />;
  const detail = `/${kind === 'work' ? 'works' : 'ideas'}/${pid}`;
  if (post.authorId !== s.me || !post.mod || post.mod.status === 'review') {
    // 고칠 수 있는 상태가 아니면 상세로 돌려보낸다
    return <Navigate replace to={detail} />;
  }

  const validate = (): FieldErr[] => {
    const e: FieldErr[] = [];
    const min = kind === 'work' ? 10 : 5;
    if (f.title.trim().length < min) e.push({ field: 'e-title', msg: `제목을 ${min}자 이상 적어 주세요.` });
    const body = kind === 'work' ? f.bodyMd.replace(/^#+ .*$/gm, '') : f.bodyMd;
    if (body.trim().length < 10) e.push({ field: 'e-body', msg: '본문을 조금 더 적어 주세요.' });
    if (kind === 'work') {
      if (!work?.skill && !f.gitlabUrl.trim() && !work?.zip) e.push({ field: 'e-gitlab', msg: '저장소 링크나 ZIP 파일 중 하나는 있어야 해요.' });
      if (f.gitlabUrl.trim() && !/^https?:\/\//.test(f.gitlabUrl.trim())) e.push({ field: 'e-gitlab', msg: '저장소 링크는 http:// 또는 https:// 로 시작해야 해요.' });
    }
    return e;
  };
  const errors = tried ? validate() : [];
  const em: Record<string, string> = {};
  for (const e of errors) if (e.field && !em[e.field]) em[e.field] = e.msg;

  const save = () => {
    const e = validate();
    setTried(true);
    if (e.length) return setFocusKey((k) => k + 1);
    if (!dirty) return showToast('바뀐 내용이 없어요');
    const r = editHiddenPost(kind, pid, f);
    if (r) return showToast(r);
    setSaved(true);
    showToast('고쳤어요. 이제 재검토를 요청할 수 있어요');
    nav(detail);
  };

  return (
    <div className="compose">
      <Breadcrumb items={[{ label: '홈', to: '/' }, { label: post.title, to: detail }, { label: '수정' }]} />
      <div className="page-head">
        <h1>{kind === 'work' ? '작업물 고치기' : '아이디어 고치기'}</h1>
      </div>
      <div className="mod-banner">
        <p className="mod-banner-sub">
          <strong>{MOD_REASONS[post.mod.reason].label}</strong> — {post.mod.note}
        </p>
        {post.mod.reply && <p className="mod-banner-sub">관리자 답변: {post.mod.reply}</p>}
        <p className="mod-banner-sub">사유에 맞게 고쳐서 저장한 뒤, 상세 화면에서 재검토를 요청해 주세요.</p>
      </div>
      <form className="compose-form" noValidate onSubmit={(e) => e.preventDefault()}>
        <ErrorSummary errors={errors} focusKey={focusKey} />
        <div className="form-row">
          <label className="lbl" htmlFor="e-title">
            제목 <span className="req">필수</span>
          </label>
          <input
            id="e-title"
            className="input"
            value={f.title}
            maxLength={kind === 'work' ? 120 : 100}
            aria-invalid={!!em['e-title'] || undefined}
            aria-describedby={em['e-title'] ? errId('e-title') : undefined}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
          <FieldError field="e-title" msg={em['e-title']} />
        </div>
        <div className="form-row">
          <label className="lbl" htmlFor="e-body">
            본문 <span className="req">필수</span>
          </label>
          <MarkdownEditor id="e-body" value={f.bodyMd} onChange={(v) => setF({ ...f, bodyMd: v })} invalid={!!em['e-body']} describedBy={em['e-body'] ? errId('e-body') : undefined} />
          <FieldError field="e-body" msg={em['e-body']} />
        </div>
        {kind === 'work' && (
          <>
            {!work?.skill && (
              <div className="form-row">
                <label className="lbl" htmlFor="e-prompts">
                  사용한 프롬프트
                </label>
                <textarea id="e-prompts" className="input mono" rows={5} value={f.prompts} onChange={(e) => setF({ ...f, prompts: e.target.value })} />
              </div>
            )}
            <div className="form-row">
              <span className="lbl" id="cap-label">
                캡처 갤러리
              </span>
              <p className="hint">문제가 된 캡처는 빼고, 필요하면 가린 캡처를 다시 넣어 주세요. 첫 번째 캡처가 목록 썸네일이 돼요.</p>
              <CaptureZone images={f.images} onChange={(v) => setF({ ...f, images: v })} />
            </div>
            <div className="form-row">
              <label className="lbl" htmlFor="e-gitlab">
                저장소 링크
              </label>
              <input
                id="e-gitlab"
                className="input"
                type="url"
                inputMode="url"
                value={f.gitlabUrl}
                aria-invalid={!!em['e-gitlab'] || undefined}
                aria-describedby={describedBy(em['e-gitlab'] && errId('e-gitlab'))}
                onChange={(e) => setF({ ...f, gitlabUrl: e.target.value })}
              />
              <FieldError field="e-gitlab" msg={em['e-gitlab']} />
            </div>
          </>
        )}
        <LiveWarning findings={live} />
        <div className="form-actions sticky-actions">
          <button type="button" className="btn" onClick={() => guard(() => nav(detail))}>
            취소
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            고친 내용 저장
          </button>
        </div>
      </form>
      {dialog}
    </div>
  );
}
