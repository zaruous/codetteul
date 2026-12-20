import { useState, type Dispatch, type SetStateAction } from 'react';
import { fmtSize } from '../lib/format';
import type { Origin } from '../data/types';
import type { WorkPayload } from '../pages/ComposePage';
import { componentsText, installCommand, loadGithub, uploadSkill } from '../lib/skill';
import { useSettings } from '../lib/settings';
import { describedBy, errId, FieldError } from './ErrorSummary';
import { IconAlert, IconFile, IconX } from './Icons';

const ORIGINS: { key: Origin; label: string; desc: string }[] = [
  { key: 'mine', label: '내가 만든 스킬', desc: '스킬 폴더나 플러그인 폴더를 ZIP으로 올리면 코드뜰이 사내 설치 목록으로 배포해요.' },
  { key: 'external', label: '외부 스킬 소개', desc: 'GitHub에 공개된 스킬을 소개해요. 원작자와 라이선스를 함께 보여 주고, 랭킹에는 들어가지 않아요.' },
];

/** 설명에서 첫 문장(120자까지) */
function firstSentence(text: string) {
  const one = text.replace(/\s+/g, ' ').trim();
  const cut = one.search(/[.!?。](\s|$)/);
  const s = cut > 0 ? one.slice(0, cut + 1) : one;
  return s.length > 110 ? s.slice(0, 109) + '…' : s;
}

const skillBody = (desc: string) => `## 무엇을 하는 스킬인가요\n\n${desc}\n\n## 언제 쓰면 좋나요\n\n\n## 써 보니\n\n`;

export function SkillFields({
  f,
  setF,
  defaultBody,
  errs = {},
}: {
  f: WorkPayload;
  setF: Dispatch<SetStateAction<WorkPayload>>;
  defaultBody: string;
  /** 칸 id → 올리기 검사 오류 문구 (skill-zip, skill-ack, skill-repo) */
  errs?: Record<string, string>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { skillZipMb } = useSettings();

  /** 제목·본문이 비어 있거나 처음 틀 그대로면 스킬 설명으로 채운다. */
  const fill = (name: string, desc: string) =>
    setF((p) => ({
      ...p,
      title: p.title.trim() ? p.title : `${name} — ${firstSentence(desc)}`.slice(0, 120),
      bodyMd: p.bodyMd.trim() && p.bodyMd !== defaultBody ? p.bodyMd : skillBody(desc),
    }));

  const pickZip = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!file.name.toLowerCase().endsWith('.zip')) return setError('ZIP 파일만 올릴 수 있어요.');
    if (file.size > skillZipMb * 1024 * 1024) return setError(`ZIP 파일은 ${skillZipMb}MB까지 올릴 수 있어요.`);
    setBusy(true);
    try {
      const u = await uploadSkill(file, f.skillVersion);
      setF((p) => ({ ...p, skillUpload: u, skillVersion: u.version, skillAck: false }));
      fill(u.name, u.description);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const loadRepo = async () => {
    setError('');
    setBusy(true);
    try {
      const g = await loadGithub(f.skillRepo);
      const pick = g.plugins[0];
      setF((p) => ({ ...p, skillGithub: g, skillPick: pick.name, gitlabUrl: p.gitlabUrl.trim() ? p.gitlabUrl : g.url }));
      fill(pick.name, pick.description);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const u = f.skillUpload;
  const g = f.skillGithub;
  const picked = g?.plugins.find((p) => p.name === f.skillPick);
  const cmd =
    f.origin === 'mine'
      ? u && installCommand({ plugin: u.name, marketplace: u.marketplace, usage: '' })
      : g && picked && installCommand({ plugin: picked.name, marketplace: g.repo, usage: '' });

  return (
    <section className="form-group" aria-labelledby="skill-legend">
      <h2 id="skill-legend" className="group-title">
        스킬 설치 <span className="req">필수</span>
      </h2>
      <p className="hint">설치 명령을 만들어 상세 화면에 [명령 복사] 버튼과 함께 보여 줘요.</p>

      <div className="radio-cards two" role="radiogroup" aria-label="스킬 출처">
        {ORIGINS.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={f.origin === o.key}
            className={'radio-card' + (f.origin === o.key ? ' active' : '')}
            onClick={() => {
              setError('');
              setF((p) => ({ ...p, origin: o.key }));
            }}
          >
            <strong>{o.label}</strong>
            <span className="radio-card-desc">{o.desc}</span>
          </button>
        ))}
      </div>

      {f.origin === 'mine' ? (
        <div className={'form-row' + (errs['skill-zip'] ? ' invalid' : '')} id="skill-zip">
          <span className="lbl" id="skill-zip-label">
            스킬 ZIP
          </span>
          <p className="hint">
            SKILL.md가 있는 스킬 폴더나 Claude Code 플러그인 폴더(.claude-plugin/plugin.json)를 압축해 주세요. 폴더째 압축해도 돼요.
          </p>
          {u ? (
            <div className="skill-card">
              <div className="skill-card-head">
                <IconFile size={18} />
                <strong>{u.name}</strong>
                <span className="muted">
                  v{u.version} · {componentsText(u.components)} · {fmtSize(u.size)}
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="스킬 ZIP 빼기"
                  onClick={() => setF((p) => ({ ...p, skillUpload: null, skillAck: false }))}
                >
                  <IconX size={18} />
                </button>
              </div>
              <p className="skill-desc">{u.description}</p>
              {u.latest && <p className="hint">지금 게시된 버전은 v{u.latest}예요. 작업물을 올리면 v{u.version}이 게시돼요.</p>}
              {!u.latest && <p className="hint">작업물을 올리면 설치 목록에 게시돼요. 그 전에는 아무도 설치할 수 없어요.</p>}
              {(u.components.hooks || u.components.mcp) && (
                <p className="warn-line">
                  <IconAlert size={16} /> 훅이나 MCP 서버가 들어 있어요. 설치한 사람의 PC에서 명령이 실행되니 상세 본문에 무엇을 하는지 꼭 적어 주세요.
                </p>
              )}
              {u.findings.length > 0 && (
                <div className="zip-findings" role="alert">
                  <strong>ZIP 안에서 민감 정보로 보이는 내용 {u.findings.length}건</strong>
                  <ul className="finding-list">
                    {u.findings.map((x, i) => (
                      <li key={i}>
                        <code>{x.file}</code>
                        {x.line > 0 && `:${x.line}`} — {x.kind} {x.masked && <span className="muted">{x.masked}</span>}
                      </li>
                    ))}
                  </ul>
                  <label className="check">
                    <input
                      type="checkbox"
                      id="skill-ack"
                      checked={f.skillAck}
                      aria-invalid={!!errs['skill-ack'] || undefined}
                      aria-describedby={errs['skill-ack'] ? errId('skill-ack') : undefined}
                      onChange={(e) => setF((p) => ({ ...p, skillAck: e.target.checked }))}
                    />
                    확인했어요. 지워도 되는 값이거나 예시 값이에요.
                  </label>
                  <FieldError field="skill-ack" msg={errs['skill-ack']} />
                </div>
              )}
            </div>
          ) : (
            <div className="skill-pick">
              <label className="btn file-btn">
                <IconFile size={18} /> {busy ? '검사하는 중…' : 'ZIP 파일 고르기'} <span className="muted">({skillZipMb}MB까지)</span>
                <input
                  type="file"
                  accept=".zip,application/zip"
                  className="sr-only"
                  aria-labelledby="skill-zip-label"
                  aria-invalid={!!errs['skill-zip'] || undefined}
                  aria-describedby={errs['skill-zip'] ? errId('skill-zip') : undefined}
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void pickZip(file);
                  }}
                />
              </label>
              <input
                className="input version-input"
                aria-label="버전"
                placeholder="버전 (비우면 자동)"
                value={f.skillVersion}
                maxLength={20}
                onChange={(e) => setF((p) => ({ ...p, skillVersion: e.target.value }))}
              />
            </div>
          )}
          <FieldError field="skill-zip" msg={errs['skill-zip']} />
        </div>
      ) : (
        <div className={'form-row' + (errs['skill-repo'] ? ' invalid' : '')}>
          <label className="lbl" htmlFor="skill-repo">
            GitHub 저장소
          </label>
          <p className="hint">Claude Code 설치 목록(.claude-plugin/marketplace.json)이 있는 공개 저장소만 설치 명령을 만들 수 있어요.</p>
          <div className="skill-pick">
            <input
              id="skill-repo"
              className="input"
              placeholder="https://github.com/owner/repo"
              aria-invalid={!!errs['skill-repo'] || undefined}
              aria-describedby={describedBy(errs['skill-repo'] && errId('skill-repo'))}
              value={f.skillRepo}
              onChange={(e) => setF((p) => ({ ...p, skillRepo: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void loadRepo();
                }
              }}
            />
            <button type="button" className="btn" onClick={() => void loadRepo()} disabled={busy || !f.skillRepo.trim()}>
              {busy ? '불러오는 중…' : '불러오기'}
            </button>
          </div>
          {g && (
            <div className="skill-card">
              {g.plugins.length > 1 && (
                <div className="seg" role="radiogroup" aria-label="설치할 플러그인">
                  {g.plugins.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      role="radio"
                      aria-checked={f.skillPick === p.name}
                      className={'chip' + (f.skillPick === p.name ? ' active' : '')}
                      onClick={() => setF((x) => ({ ...x, skillPick: p.name }))}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
              {picked && (
                <>
                  <div className="skill-card-head">
                    <strong>{picked.name}</strong>
                    <span className="muted">
                      {picked.version ? `v${picked.version} · ` : ''}원작자 {g.author ?? '알 수 없음'} · {g.license ? `${g.license} 라이선스` : '라이선스 없음'}
                    </span>
                  </div>
                  <p className="skill-desc">{picked.description}</p>
                </>
              )}
              {!g.license && (
                <p className="warn-line">
                  <IconAlert size={16} /> 라이선스가 없는 저장소예요. 파일을 옮겨 올리지 말고 링크로만 소개해 주세요.
                </p>
              )}
            </div>
          )}
          <FieldError field="skill-repo" msg={errs['skill-repo']} />
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {cmd && (
        <div className="form-row">
          <span className="lbl">설치 명령 미리 보기</span>
          <pre className="cmd">{cmd}</pre>
        </div>
      )}

      <div className="form-row">
        <label className="lbl" htmlFor="skill-usage">
          이렇게 불러 쓰세요
        </label>
        <p className="hint">설치한 뒤 Claude Code에 이렇게 말하면 스킬이 동작해요. 여러 개면 줄에 --- 만 적어 나눠요.</p>
        <textarea
          id="skill-usage"
          className="input mono"
          rows={4}
          placeholder="예: 주문 처리 흐름을 시퀀스 다이어그램으로 그려 줘"
          value={f.skillUsage}
          onChange={(e) => setF((p) => ({ ...p, skillUsage: e.target.value }))}
        />
      </div>
    </section>
  );
}
