import { useMemo, useRef, useState, type ClipboardEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Breadcrumb, Empty } from '../components/Bits';
import { IconAlert, IconFile, IconImage, IconX } from '../components/Icons';
import { MarkdownEditor } from '../components/Markdown';
import { SensitiveDialog } from '../components/SensitiveDialog';
import { AI_BADGE_ORDER, AI_BADGES, AI_TOOLS, DIVISIONS, IDEA_KIND_ORDER, IDEA_KINDS, MAX_TYPES, typeName, typesOf } from '../data/categories';
import { displayUrl, MAX_ZIP_BYTES, registerImageFile } from '../data/files';
import { createIdea, createWork, deleteDraft, saveDraft, showToast, useAppState } from '../data/store';
import type { AiBadge, Division, IdeaKind, Origin, SkillInfo, ZipInfo } from '../data/types';
import { fmtSize, timeAgo } from '../lib/format';
import { scanSensitive, summarizeKinds, type Finding } from '../lib/sensitive';
import { SkillFields } from '../components/SkillFields';
import { isSkillType, publishSkill, type GithubSkill, type SkillUpload } from '../lib/skill';

type Tab = 'work' | 'idea' | 'drafts';
const TABS: { key: Tab; label: string }[] = [
  { key: 'work', label: '작업물' },
  { key: 'idea', label: '아이디어' },
  { key: 'drafts', label: '임시 저장' },
];

export default function ComposePage() {
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const tab = (TABS.some((t) => t.key === sp.get('tab')) ? sp.get('tab') : 'work') as Tab;
  const draftId = sp.get('draft') ?? undefined;
  const ideaParam = sp.get('idea');

  return (
    <div className="compose">
      <Breadcrumb items={[{ label: '홈', to: '/' }, { label: '올리기' }]} />
      <div className="page-head">
        <h1>올리기</h1>
      </div>
      <div className="tabs" role="tablist" aria-label="올릴 종류">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={'tab' + (tab === t.key ? ' active' : '')} onClick={() => setSp({ tab: t.key })}>
            {t.label}
            {t.key === 'drafts' && s.drafts.length > 0 && <span className="count">{s.drafts.length}</span>}
          </button>
        ))}
      </div>
      {tab === 'work' && <WorkForm key={`w-${draftId ?? ''}-${ideaParam ?? ''}`} draftId={draftId} ideaId={ideaParam ? Number(ideaParam) : undefined} />}
      {tab === 'idea' && <IdeaForm key={`i-${draftId ?? ''}`} draftId={draftId} />}
      {tab === 'drafts' && <DraftList onOpen={(kind, id) => setSp({ tab: kind, draft: id })} />}
    </div>
  );
}

/* ---------------- 작업물 ---------------- */

interface WorkPayload {
  title: string;
  division: Division;
  types: string[];
  primaryType: string;
  aiBadge: AiBadge;
  aiTools: string[];
  aiToolOther: string;
  prompts: string;
  gitlabUrl: string;
  zip: ZipInfo | null;
  images: string[];
  bodyMd: string;
  ideaId: number | null;
  /* 스킬 유형일 때 */
  origin: Origin;
  skillUpload: SkillUpload | null;
  skillVersion: string;
  skillRepo: string;
  skillGithub: GithubSkill | null;
  skillPick: string;
  skillUsage: string;
  /** ZIP 안의 민감 정보를 확인했음 */
  skillAck: boolean;
}

export type { WorkPayload };

const emptyWork = (ideaId?: number): WorkPayload => ({
  title: '',
  division: 'work',
  types: [],
  primaryType: '',
  aiBadge: 'ai_assisted',
  aiTools: [],
  aiToolOther: '',
  prompts: '',
  gitlabUrl: '',
  zip: null,
  images: [],
  bodyMd: '## 어떤 문제가 있었나요\n\n\n## 무엇을 만들었나요\n\n\n## 결과\n\n',
  ideaId: ideaId ?? null,
  origin: 'mine',
  skillUpload: null,
  skillVersion: '',
  skillRepo: '',
  skillGithub: null,
  skillPick: '',
  skillUsage: '',
  skillAck: false,
});

function WorkForm({ draftId, ideaId }: { draftId?: string; ideaId?: number }) {
  const s = useAppState();
  const nav = useNavigate();
  const draft = draftId ? s.drafts.find((d) => d.id === draftId && d.kind === 'work') : undefined;
  const [f, setF] = useState<WorkPayload>(() => (draft ? { ...emptyWork(), ...(draft.payload as Partial<WorkPayload>) } : emptyWork(ideaId)));
  const [curDraft, setCurDraft] = useState(draft?.id);
  const [errors, setErrors] = useState<string[]>([]);
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [busy, setBusy] = useState(false);
  const isSkill = f.types.some(isSkillType);
  const external = isSkill && f.origin === 'external';
  const errRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof WorkPayload>(k: K, v: WorkPayload[K]) => setF((p) => ({ ...p, [k]: v }));

  const live = useMemo(
    () =>
      scanSensitive([
        { name: '제목', text: f.title },
        { name: '본문', text: f.bodyMd },
        { name: '프롬프트', text: f.prompts },
        { name: '저장소 링크', text: f.gitlabUrl },
        { name: '호출 예시', text: f.skillUsage },
      ]),
    [f.title, f.bodyMd, f.prompts, f.gitlabUrl, f.skillUsage],
  );

  const fromIdea = f.ideaId ? s.ideas.find((i) => i.id === f.ideaId) : undefined;

  const setDivision = (d: Division) => setF((p) => (p.division === d ? p : { ...p, division: d, types: [], primaryType: '' }));

  const toggleType = (code: string) =>
    setF((p) => {
      if (p.types.includes(code)) {
        const types = p.types.filter((t) => t !== code);
        return { ...p, types, primaryType: p.primaryType === code ? (types[0] ?? '') : p.primaryType };
      }
      if (p.types.length >= MAX_TYPES) return p;
      return { ...p, types: [...p.types, code], primaryType: p.primaryType || code };
    });

  const setBadge = (b: AiBadge) =>
    setF((p) => ({ ...p, aiBadge: b, aiTools: b === 'handmade' ? [] : p.aiTools, aiToolOther: b === 'handmade' ? '' : p.aiToolOther }));

  const toggleTool = (t: string) => setF((p) => ({ ...p, aiTools: p.aiTools.includes(t) ? p.aiTools.filter((x) => x !== t) : [...p.aiTools, t] }));

  const validate = () => {
    const e: string[] = [];
    if (!f.title.trim()) e.push('제목을 입력해 주세요.');
    else if (f.title.trim().length < 10) e.push('제목은 무엇을 해서 어떤 결과가 났는지 10자 이상으로 적어 주세요.');
    if (f.types.length === 0) e.push('유형을 하나 이상 골라 주세요.');
    if (!f.primaryType) e.push('대표 유형을 골라 주세요.');
    if (isSkill && !external) {
      if (!f.skillUpload) e.push('스킬 ZIP을 올려 주세요.');
      else if (f.skillUpload.findings.length > 0 && !f.skillAck) e.push('ZIP 안의 민감 정보를 확인하고 체크해 주세요.');
    }
    if (external && !(f.skillGithub && f.skillGithub.plugins.some((p) => p.name === f.skillPick))) {
      e.push('GitHub 저장소를 불러오고 설치할 플러그인을 골라 주세요.');
    }
    if (!isSkill && !f.gitlabUrl.trim() && !f.zip) e.push('저장소 링크나 ZIP 파일 중 하나는 있어야 해요.');
    if (f.gitlabUrl.trim() && !/^https?:\/\//.test(f.gitlabUrl.trim())) e.push('저장소 링크는 http:// 또는 https:// 로 시작해야 해요.');
    if (f.bodyMd.replace(/^#+ .*$/gm, '').trim().length < 10) e.push('본문을 조금 더 적어 주세요.');
    if (!external && f.aiBadge !== 'handmade' && f.aiTools.length === 0 && !f.aiToolOther.trim()) e.push('사용한 AI를 골라 주세요.');
    return e;
  };

  const publish = async () => {
    if (busy) return;
    let skill: SkillInfo | undefined;
    let zip = f.zip ?? undefined;
    let gitlabUrl = f.gitlabUrl.trim() || undefined;
    if (isSkill && !external && f.skillUpload) {
      const u = f.skillUpload;
      setBusy(true);
      try {
        await publishSkill(u.name, u.version);
      } catch (err) {
        setErrors([`스킬을 게시하지 못했어요. ${(err as Error).message}`]);
        requestAnimationFrame(() => errRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
        return;
      } finally {
        setBusy(false);
      }
      skill = { plugin: u.name, marketplace: u.marketplace, version: u.version, components: u.components, usage: f.skillUsage };
      zip = { name: `${u.name}-${u.version}.zip`, size: u.size };
    } else if (external && f.skillGithub) {
      const g = f.skillGithub;
      const p = g.plugins.find((x) => x.name === f.skillPick)!;
      skill = { plugin: p.name, marketplace: g.repo, version: p.version, author: g.author, license: g.license, usage: f.skillUsage };
      zip = undefined;
      gitlabUrl ??= g.url;
    }
    const tools = external ? [] : [...f.aiTools, ...f.aiToolOther.split(',').map((t) => t.trim()).filter(Boolean)];
    const id = createWork({
      title: f.title.trim(),
      bodyMd: f.bodyMd,
      division: f.division,
      types: f.types,
      primaryType: f.primaryType,
      aiBadge: f.aiBadge,
      gitlabUrl,
      zip,
      aiTools: tools,
      prompts: external ? '' : f.prompts,
      images: f.images,
      ideaId: f.ideaId ?? undefined,
      origin: external ? 'external' : 'mine',
      skill,
    });
    if (curDraft) deleteDraft(curDraft);
    showToast('작업물을 올렸어요');
    nav(`/works/${id}`);
  };

  const submit = () => {
    const e = validate();
    setErrors(e);
    if (e.length) {
      requestAnimationFrame(() => errRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      return;
    }
    if (live.length) {
      setFindings(live);
      return;
    }
    publish();
  };

  const onSaveDraft = () => {
    const id = saveDraft({ id: curDraft, kind: 'work', title: f.title.trim() || '제목 없는 작업물', payload: f });
    setCurDraft(id);
    showToast('임시 저장했어요');
  };

  return (
    <form className="compose-form" onSubmit={(e) => e.preventDefault()} noValidate>
      {fromIdea && (
        <p className="from-idea">
          아이디어 <strong>{fromIdea.title}</strong>에서 시작한 작업물이에요. 올리면 아이디어가 "완성"으로 바뀌어요.
        </p>
      )}
      <div className="form-row">
        <label className="lbl" htmlFor="w-title">
          제목 <span className="req">필수</span>
        </label>
        <p className="hint" id="w-title-hint">
          무엇을 해서 어떤 결과가 났는지 결론부터 한 문장으로 적어 주세요.
        </p>
        <input
          id="w-title"
          className="input"
          aria-describedby="w-title-hint"
          placeholder="예: 배포 체크리스트를 자동화해서 준비 시간을 40분에서 5분으로 줄였어요"
          value={f.title}
          maxLength={120}
          onChange={(e) => set('title', e.target.value)}
        />
      </div>

      <fieldset className="form-row">
        <legend className="lbl">
          구분 <span className="req">필수</span>
        </legend>
        <div className="seg">
          {(['work', 'nonwork'] as Division[]).map((d) => (
            <button key={d} type="button" className={'chip' + (f.division === d ? ' active' : '')} aria-pressed={f.division === d} onClick={() => setDivision(d)}>
              {DIVISIONS[d]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="form-row">
        <legend className="lbl">
          유형 <span className="req">필수</span>
        </legend>
        <p className="hint">
          최대 {MAX_TYPES}개까지 고르고, 그중 하나를 대표로 정해 주세요. 유형별 랭킹은 대표 유형 기준이에요. ({f.types.length}/{MAX_TYPES})
        </p>
        <div className="seg">
          {typesOf(f.division).map((t) => {
            const on = f.types.includes(t.code);
            return (
              <button
                key={t.code}
                type="button"
                className={'chip' + (on ? ' active' : '')}
                aria-pressed={on}
                disabled={!on && f.types.length >= MAX_TYPES}
                onClick={() => toggleType(t.code)}
              >
                {t.name}
              </button>
            );
          })}
        </div>
        {f.types.length > 0 && (
          <div className="primary-pick" role="radiogroup" aria-label="대표 유형">
            <span className="hint">대표 유형</span>
            {f.types.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={f.primaryType === t} className={'chip chip-radio' + (f.primaryType === t ? ' active' : '')} onClick={() => set('primaryType', t)}>
                <span className="radio-dot" aria-hidden="true" />
                {typeName(t)}
              </button>
            ))}
          </div>
        )}
      </fieldset>

      {isSkill && <SkillFields f={f} setF={setF} defaultBody={emptyWork().bodyMd} />}

      {!external && (
      <>
      <fieldset className="form-row">
        <legend className="lbl">AI 배지</legend>
        <div className="radio-cards" role="radiogroup">
          {AI_BADGE_ORDER.map((b) => (
            <button key={b} type="button" role="radio" aria-checked={f.aiBadge === b} className={'radio-card' + (f.aiBadge === b ? ' active' : '')} onClick={() => setBadge(b)}>
              <span className={`badge badge-${b}`}>{AI_BADGES[b].label}</span>
              <span className="radio-card-desc">{AI_BADGES[b].desc}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <section className="form-group" aria-labelledby="howmade-legend">
        <h2 id="howmade-legend" className="group-title">
          어떻게 만들었나요
        </h2>
        {f.aiBadge === 'handmade' ? (
          <p className="muted">직접 제작을 골랐어요. AI 관련 항목은 비워 둬요.</p>
        ) : (
          <>
            <fieldset className="form-row">
              <legend className="lbl">사용한 AI</legend>
              <div className="seg">
                {AI_TOOLS.map((t) => (
                  <button key={t} type="button" className={'chip' + (f.aiTools.includes(t) ? ' active' : '')} aria-pressed={f.aiTools.includes(t)} onClick={() => toggleTool(t)}>
                    {t}
                  </button>
                ))}
              </div>
              <input className="input mt8" placeholder="다른 도구가 있다면 쉼표로 적어 주세요" value={f.aiToolOther} onChange={(e) => set('aiToolOther', e.target.value)} aria-label="그 밖의 AI 도구" />
            </fieldset>

            <div className="form-row">
              <label className="lbl" htmlFor="w-prompts">
                사용한 프롬프트
              </label>
              <p className="hint">핵심 프롬프트를 적어 주세요. 여러 개면 줄에 --- 만 적어 나눠요.</p>
              <textarea id="w-prompts" className="input mono" rows={5} value={f.prompts} onChange={(e) => set('prompts', e.target.value)} />
            </div>
          </>
        )}
      </section>
      </>
      )}

      <div className="form-row">
        <label className="lbl" htmlFor="w-body">
          본문 <span className="req">필수</span>
        </label>
        <MarkdownEditor id="w-body" value={f.bodyMd} onChange={(v) => set('bodyMd', v)} />
      </div>

      <div className="form-row">
        <span className="lbl" id="cap-label">
          캡처 갤러리
        </span>
        <p className="hint">첫 번째 캡처가 목록 썸네일이 돼요.</p>
        <CaptureZone images={f.images} onChange={(v) => set('images', v)} />
      </div>

      <section className="form-group" aria-labelledby="share-legend">
        <h2 id="share-legend" className="group-title">
          코드와 파일 {isSkill ? <span className="muted">선택</span> : <span className="req">둘 중 하나 필수</span>}
        </h2>
        <div className="form-row">
          <label className="lbl" htmlFor="w-gitlab">
            저장소 링크
          </label>
          <p className="hint">GitLab이나 GitHub 저장소 주소를 적어 주세요.</p>
          <input id="w-gitlab" className="input" type="url" inputMode="url" placeholder="https://gitlab.example.com/그룹/프로젝트" value={f.gitlabUrl} onChange={(e) => set('gitlabUrl', e.target.value)} />
        </div>
        {!isSkill && (
        <div className="form-row">
          <span className="lbl">ZIP 파일</span>
          {f.zip ? (
            <div className="file-pill">
              <IconFile size={18} />
              <span className="file-name">{f.zip.name}</span>
              <span className="muted">{fmtSize(f.zip.size)}</span>
              <button type="button" className="icon-btn" aria-label="ZIP 파일 빼기" onClick={() => set('zip', null)}>
                <IconX size={18} />
              </button>
            </div>
          ) : (
            <label className="btn file-btn">
              <IconFile size={18} /> ZIP 파일 고르기 <span className="muted">(50MB까지)</span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  if (!file.name.toLowerCase().endsWith('.zip')) return showToast('ZIP 파일만 올릴 수 있어요');
                  if (file.size > MAX_ZIP_BYTES) return showToast('ZIP 파일은 50MB까지 올릴 수 있어요');
                  set('zip', { name: file.name, size: file.size });
                }}
              />
            </label>
          )}
        </div>
        )}
      </section>

      <LiveWarning findings={live} />

      {errors.length > 0 && (
        <div className="error-box" role="alert" ref={errRef}>
          <strong>확인해 주세요</strong>
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="form-actions sticky-actions">
        <button type="button" className="btn" onClick={onSaveDraft}>
          임시 저장
        </button>
        <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
          {busy ? '올리는 중…' : '작업물 올리기'}
        </button>
      </div>

      {findings && (
        <SensitiveDialog
          findings={findings}
          onFix={() => setFindings(null)}
          onForce={() => {
            setFindings(null);
            publish();
          }}
        />
      )}
    </form>
  );
}

function CaptureZone({ images, onChange }: { images: string[]; onChange: (v: string[]) => void }) {
  const add = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return showToast('이미지가 없어요. 캡처를 복사한 뒤 붙여 넣어 주세요');
    try {
      const urls = await Promise.all(imgs.map(registerImageFile));
      onChange([...images, ...urls]);
    } catch (err) {
      showToast((err as Error).message);
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const files = Array.from(e.clipboardData.files);
    if (files.length) {
      e.preventDefault();
      void add(files);
    }
  };
  const move = (i: number) => onChange([images[i], ...images.filter((_, n) => n !== i)]);

  return (
    <div>
      <div
        className="dropzone"
        tabIndex={0}
        role="button"
        aria-labelledby="cap-label"
        aria-describedby="cap-help"
        onPaste={onPaste}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add(Array.from(e.dataTransfer.files));
        }}
      >
        <IconImage size={26} />
        <span id="cap-help">여기를 누르고 Ctrl+V로 캡처를 붙여 넣거나, 이미지를 끌어다 놓으세요.</span>
        <label className="btn">
          파일에서 고르기
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              void add(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {images.length > 0 && (
        <ul className="cap-thumbs">
          {images.map((src, i) => (
            <li key={src + i}>
              <img src={displayUrl(src)} alt={`캡처 ${i + 1}`} />
              {i === 0 ? (
                <span className="cap-first">썸네일</span>
              ) : (
                <button type="button" className="cap-action" onClick={() => move(i)}>
                  썸네일로
                </button>
              )}
              <button type="button" className="icon-btn cap-remove" aria-label={`캡처 ${i + 1} 빼기`} onClick={() => onChange(images.filter((_, n) => n !== i))}>
                <IconX size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LiveWarning({ findings }: { findings: Finding[] }) {
  if (!findings.length) return null;
  return (
    <div className="warn-banner" role="status">
      <IconAlert size={20} />
      <div>
        <strong>민감 정보로 보이는 내용 {findings.length}건</strong>
        <p>
          {summarizeKinds(findings)} — 올리기 전에 지우거나 가려 주세요.
        </p>
      </div>
    </div>
  );
}

/* ---------------- 아이디어 ---------------- */

interface IdeaPayload {
  kind: IdeaKind;
  title: string;
  division: Division | '';
  bodyMd: string;
}

function IdeaForm({ draftId }: { draftId?: string }) {
  const s = useAppState();
  const nav = useNavigate();
  const draft = draftId ? s.drafts.find((d) => d.id === draftId && d.kind === 'idea') : undefined;
  // 종류가 없던 이전 임시 저장은 '제안해요'로 연다.
  const [f, setF] = useState<IdeaPayload>(() => ({ kind: 'propose', title: '', division: '', bodyMd: '', ...(draft?.payload as Partial<IdeaPayload> | undefined) }));
  const [curDraft, setCurDraft] = useState(draft?.id);
  const [errors, setErrors] = useState<string[]>([]);
  const [findings, setFindings] = useState<Finding[] | null>(null);

  const live = useMemo(
    () =>
      scanSensitive([
        { name: '제목', text: f.title },
        { name: '본문', text: f.bodyMd },
      ]),
    [f.title, f.bodyMd],
  );

  const publish = () => {
    const id = createIdea({ kind: f.kind, title: f.title.trim(), bodyMd: f.bodyMd, division: f.division || undefined });
    if (curDraft) deleteDraft(curDraft);
    showToast('아이디어를 올렸어요');
    nav(`/ideas/${id}`);
  };

  const submit = () => {
    const e: string[] = [];
    if (f.title.trim().length < 5) e.push('제목을 5자 이상 적어 주세요.');
    if (f.bodyMd.trim().length < 10) e.push('어떤 문제를 풀고 싶은지 본문에 조금 더 적어 주세요.');
    setErrors(e);
    if (e.length) return;
    if (live.length) return setFindings(live);
    publish();
  };

  return (
    <form className="compose-form" onSubmit={(e) => e.preventDefault()} noValidate>
      <fieldset className="form-row">
        <legend className="lbl">
          종류 <span className="req">필수</span>
        </legend>
        <div className="radio-cards two" role="radiogroup" aria-label="아이디어 종류">
          {IDEA_KIND_ORDER.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={f.kind === k} className={'radio-card' + (f.kind === k ? ' active' : '')} onClick={() => setF({ ...f, kind: k })}>
              <strong>{IDEA_KINDS[k].label}</strong>
              <span className="radio-card-desc">{IDEA_KINDS[k].desc}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="form-row">
        <label className="lbl" htmlFor="i-title">
          제목 <span className="req">필수</span>
        </label>
        <input id="i-title" className="input" placeholder={f.kind === 'request' ? '예: 회의록을 액션 아이템으로 바꿔 주는 기능을 구현해 주세요' : '예: 회의록을 액션 아이템으로 바꿔 주는 도구'} value={f.title} maxLength={100} onChange={(e) => setF({ ...f, title: e.target.value })} />
      </div>
      <fieldset className="form-row">
        <legend className="lbl">
          구분 <span className="muted">(선택)</span>
        </legend>
        <div className="seg">
          {([['', '상관없음'], ['work', '업무용'], ['nonwork', '비업무용']] as const).map(([k, label]) => (
            <button key={k} type="button" className={'chip' + (f.division === k ? ' active' : '')} aria-pressed={f.division === k} onClick={() => setF({ ...f, division: k })}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="form-row">
        <label className="lbl" htmlFor="i-body">
          본문 <span className="req">필수</span>
        </label>
        <p className="hint">{f.kind === 'request' ? '무엇이 필요한지, 지금 어떻게 하고 있는지, 어떻게 동작하면 좋겠는지 적어 주세요.' : '어떤 불편이 있는지, 무엇이 있으면 좋겠는지 적어 주세요.'}</p>
        <MarkdownEditor id="i-body" value={f.bodyMd} onChange={(v) => setF({ ...f, bodyMd: v })} />
      </div>

      <LiveWarning findings={live} />
      {errors.length > 0 && (
        <div className="error-box" role="alert">
          <strong>확인해 주세요</strong>
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="form-actions sticky-actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            setCurDraft(saveDraft({ id: curDraft, kind: 'idea', title: f.title.trim() || '제목 없는 아이디어', payload: f }));
            showToast('임시 저장했어요');
          }}
        >
          임시 저장
        </button>
        <button type="button" className="btn btn-primary" onClick={submit}>
          아이디어 올리기
        </button>
      </div>
      {findings && (
        <SensitiveDialog
          findings={findings}
          onFix={() => setFindings(null)}
          onForce={() => {
            setFindings(null);
            publish();
          }}
        />
      )}
    </form>
  );
}

/* ---------------- 임시 저장 ---------------- */

function DraftList({ onOpen }: { onOpen: (kind: 'work' | 'idea', id: string) => void }) {
  const s = useAppState();
  const list = [...s.drafts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (!list.length)
    return (
      <Empty>
        임시 저장한 글이 없어요.
        <br />
        <Link to="/new?tab=work" className="btn btn-primary" style={{ marginTop: 16 }}>
          작업물 쓰기
        </Link>
      </Empty>
    );
  return (
    <ul className="draft-list">
      {list.map((d) => (
        <li key={d.id}>
          <div className="draft-info">
            <span className="type-tag">{d.kind === 'work' ? '작업물' : '아이디어'}</span>
            <strong>{d.title}</strong>
            <span className="muted">{timeAgo(d.updatedAt)} 저장</span>
          </div>
          <div className="draft-actions">
            <button className="btn" onClick={() => deleteDraft(d.id)}>
              삭제
            </button>
            <button className="btn btn-primary" onClick={() => onOpen(d.kind, d.id)}>
              이어서 쓰기
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
