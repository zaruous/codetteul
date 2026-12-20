import { useEffect, useState } from 'react';
import { showToast, updateWorkSkill, useAppState } from '../data/store';
import type { Work } from '../data/types';
import { useCopy } from '../lib/clipboard';
import { fmtDate, fmtSize } from '../lib/format';
import { componentsText, getSkill, publishSkill, uploadSkill, type SkillPackage, type SkillUpload } from '../lib/skill';
import { IconAlert, IconCheck, IconCopy, IconFile } from './Icons';
import '../styles/install.css';

/**
 * 스킬의 긴 정보: "이렇게 불러 쓰세요" 예시와 버전 기록.
 * 설치 명령·복사·버전·구성 요소는 화면 위쪽의 InstallCard 에 있다.
 */
export function InstallBox({ work }: { work: Work }) {
  const skill = work.skill!;
  const external = work.origin === 'external';
  const usage = skill.usage
    .split(/\n-{3,}\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (!usage.length && external) return null;

  return (
    <section className="section install-box" aria-labelledby="skill-use-h">
      <h2 id="skill-use-h">{usage.length ? '이렇게 불러 쓰세요' : '버전 기록'}</h2>
      {usage.length > 0 && (
        <div className="prompts">
          {usage.map((u, i) => (
            <UsageBlock key={i} n={i + 1} text={u} />
          ))}
        </div>
      )}

      {!external && <Versions work={work} titled={usage.length > 0} />}
    </section>
  );
}

function UsageBlock({ n, text }: { n: number; text: string }) {
  const [copied, copy] = useCopy();
  return (
    <div className="prompt">
      <div className="prompt-head">
        <span>예시 {n}</span>
        <button type="button" className="btn btn-ghost btn-compact" onClick={() => void copy(text)} aria-label={`예시 ${n} 복사`}>
          {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
          {copied ? '복사됨' : '복사'}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}

/** 내가 만든 스킬: 버전 기록과(작성자에게) 새 버전 올리기 */
function Versions({ work, titled }: { work: Work; titled: boolean }) {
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
    <div className={'versions' + (titled ? '' : ' versions-only')}>
      {titled && <h3>버전 기록</h3>}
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
