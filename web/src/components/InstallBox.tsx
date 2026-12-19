import { useEffect, useState } from 'react';
import { showToast, updateWorkSkill, useAppState } from '../data/store';
import type { Work } from '../data/types';
import { fmtDate, fmtSize } from '../lib/format';
import {
  componentsText,
  getSkill,
  installCommand,
  publishSkill,
  uploadSkill,
  type SkillPackage,
  type SkillUpload,
} from '../lib/skill';
import { IconAlert, IconCheck, IconCopy, IconExternal, IconFile } from './Icons';

/** http 로 접속하면 Clipboard API 를 못 쓰므로 예전 방식으로도 시도한다. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function InstallBox({ work }: { work: Work }) {
  const skill = work.skill!;
  const cmd = installCommand(skill);
  const [copied, setCopied] = useState(false);
  const external = work.origin === 'external';
  const usage = skill.usage
    .split(/\n-{3,}\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const copy = async () => {
    if (!cmd) return;
    if (await copyText(cmd)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } else showToast('복사하지 못했어요. 명령을 직접 선택해 복사해 주세요.');
  };

  return (
    <section className="section install-box" aria-labelledby="install-h">
      <h2 id="install-h">설치</h2>
      <div className="install-meta">
        <code>{skill.plugin}</code>
        {skill.version && <span>v{skill.version}</span>}
        {skill.components && <span>{componentsText(skill.components)}</span>}
      </div>
      {external && (
        <p className="install-origin">
          외부 스킬 · 원작자 <strong>{skill.author ?? '알 수 없음'}</strong> · {skill.license ? `${skill.license} 라이선스` : '라이선스 없음'}
          {work.gitlabUrl && (
            <>
              {' · '}
              <a href={work.gitlabUrl} target="_blank" rel="noopener noreferrer">
                원본 저장소 <IconExternal size={14} />
              </a>
            </>
          )}
        </p>
      )}
      {(skill.components?.hooks || skill.components?.mcp) && (
        <p className="warn-line">
          <IconAlert size={16} /> 훅이나 MCP 서버가 들어 있어요. 설치하면 내 PC에서 명령이 실행될 수 있으니 본문을 읽고 설치하세요.
        </p>
      )}

      {cmd ? (
        <>
          <pre className="cmd" aria-label="설치 명령">
            {cmd}
          </pre>
          <div className="install-actions">
            <button type="button" className="btn btn-primary" onClick={copy}>
              {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
              {copied ? '복사했어요' : '명령 복사'}
            </button>
          </div>
          <ul className="install-hints hint">
            <li>복사한 명령을 터미널에 붙여 넣어 실행하세요. Claude Code 대화 중이라면 입력창에 ! 를 앞에 붙여 실행해도 돼요.</li>
            <li>설치한 스킬은 Claude Code를 다시 시작하면 적용돼요.</li>
          </ul>
        </>
      ) : (
        <p className="muted">설치 정보가 올바르지 않아 설치 명령을 만들 수 없어요.</p>
      )}

      {usage.length > 0 && (
        <div className="prompts">
          <h3>이렇게 불러 쓰세요</h3>
          {usage.map((u, i) => (
            <UsageBlock key={i} n={i + 1} text={u} />
          ))}
        </div>
      )}

      {!external && <Versions work={work} />}
    </section>
  );
}

function UsageBlock({ n, text }: { n: number; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="prompt">
      <div className="prompt-head">
        <span>예시 {n}</span>
        <button
          className="btn btn-ghost btn-compact"
          onClick={async () => {
            if (await copyText(text)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }
          }}
        >
          {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
          {copied ? '복사됨' : '복사'}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}

/** 내가 만든 스킬: 버전 기록과(작성자에게) 새 버전 올리기 */
function Versions({ work }: { work: Work }) {
  const s = useAppState();
  const skill = work.skill!;
  const [pkg, setPkg] = useState<SkillPackage | null>(null);
  const [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState<SkillUpload | null>(null);
  const [version, setVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () =>
    getSkill(skill.plugin)
      .then((p) => {
        setPkg(p);
        setLoadError('');
      })
      .catch((e: Error) => setLoadError(e.message));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skill.plugin]);

  const canUpdate = work.authorId === s.me && pkg?.mine;
  const published = pkg?.versions.filter((v) => v.published) ?? [];

  const pick = async (file?: File) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const u = await uploadSkill(file, version);
      if (u.name !== skill.plugin) {
        setError(`ZIP 안의 스킬 이름이 '${u.name}'이에요. '${skill.plugin}' 스킬의 ZIP을 골라 주세요.`);
        return;
      }
      setPending(u);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await publishSkill(pending.name, pending.version);
      updateWorkSkill(
        work.id,
        { ...skill, version: pending.version, components: pending.components },
        { name: `${pending.name}-${pending.version}.zip`, size: pending.size },
      );
      showToast(`v${pending.version}을 게시했어요`);
      setPending(null);
      setVersion('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="versions">
      <h3>버전 기록</h3>
      {loadError && <p className="error">{loadError}</p>}
      {published.length > 0 ? (
        <ul className="version-list">
          {published.map((v) => (
            <li key={v.version}>
              <strong>v{v.version}</strong>
              <span className="muted">{fmtDate(v.created_at)}</span>
              <span className="muted">{fmtSize(v.size)}</span>
              {v.version === skill.version && <span className="version-now">설치 목록</span>}
            </li>
          ))}
        </ul>
      ) : (
        !loadError && <p className="muted">불러오는 중…</p>
      )}

      {canUpdate && (
        <div className="version-new">
          {pending ? (
            <div className="skill-card">
              <div className="skill-card-head">
                <IconFile size={18} />
                <strong>v{pending.version}</strong>
                <span className="muted">
                  {componentsText(pending.components)} · {fmtSize(pending.size)}
                </span>
              </div>
              {pending.findings.length > 0 && (
                <p className="warn-line">
                  <IconAlert size={16} /> 민감 정보로 보이는 내용 {pending.findings.length}건:{' '}
                  {pending.findings
                    .slice(0, 3)
                    .map((x) => `${x.file} (${x.kind})`)
                    .join(', ')}
                </p>
              )}
              <div className="install-actions">
                <button type="button" className="btn btn-primary" onClick={publish} disabled={busy}>
                  {pending.findings.length ? '확인했어요, 게시하기' : '게시하기'}
                </button>
                <button type="button" className="btn" onClick={() => setPending(null)} disabled={busy}>
                  취소
                </button>
              </div>
            </div>
          ) : (
            <div className="skill-pick">
              <label className="btn file-btn">
                <IconFile size={18} /> {busy ? '검사하는 중…' : '새 버전 올리기'}
                <input
                  type="file"
                  accept=".zip,application/zip"
                  className="sr-only"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void pick(file);
                  }}
                />
              </label>
              <input
                className="input version-input"
                aria-label="새 버전"
                placeholder="버전 (비우면 자동)"
                value={version}
                maxLength={20}
                onChange={(e) => setVersion(e.target.value)}
              />
            </div>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
