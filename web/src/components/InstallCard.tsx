import { useId, useState } from 'react';
import { recordInstall } from '../data/installs';
import type { Work } from '../data/types';
import { selectAll, useCopy } from '../lib/clipboard';
import { fmtNum } from '../lib/format';
import { slashCommands, terminalCommand, useMarketplaceName } from '../lib/install';
import { componentsText } from '../lib/skill';
import { useTabs } from '../lib/useTabs';
import { IconAlert, IconCheck, IconCopy, IconExternal } from './Icons';
import '../styles/install.css';

type TabKey = 'terminal' | 'claude';
const TABS: { key: TabKey; label: string }[] = [
  { key: 'terminal', label: '터미널' },
  { key: 'claude', label: 'Claude Code 안에서' },
];
const TAB_KEYS = TABS.map((t) => t.key);

/**
 * 스킬 설치 칸: 설치 명령(터미널 / Claude Code 안에서) + 복사 + 버전 + 구성 요소.
 * 작업물 상세의 오른쪽 열 맨 위(좁은 화면은 머리 바로 아래)에 놓인다.
 */
export function InstallCard({ work }: { work: Work }) {
  const skill = work.skill!;
  const external = work.origin === 'external';
  const name = useMarketplaceName(skill, !external);
  const terminal = terminalCommand(skill);
  const slash = slashCommands(skill, name);
  const uid = useId();
  // 설치하는 명령(터미널, 2단계)을 복사하면 설치 1번으로 센다. 규칙은 data/installs.ts
  const countInstall = () => recordInstall(work.id);
  const [tab, setTab] = useState<TabKey>('terminal');
  const { tabProps, panelProps } = useTabs({
    keys: TAB_KEYS,
    selected: tab,
    onSelect: setTab,
    idBase: `${uid}-install`,
  });

  return (
    <section className="side-card install-card" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`} className="side-title">
        설치
      </h2>
      <div className="install-card-meta">
        <code>{skill.plugin}</code>
        {skill.version && <span>v{skill.version}</span>}
        {skill.components && <span>{componentsText(skill.components)}</span>}
        <span className="install-count">설치 {fmtNum(work.installsTotal ?? 0)}</span>
      </div>
      {external && (
        <p className="install-card-origin">
          외부 스킬 · 원작자 <strong>{skill.author ?? '알 수 없음'}</strong> ·{' '}
          {skill.license ? `${skill.license} 라이선스` : '라이선스 없음'}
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
          <IconAlert size={16} /> 훅이나 MCP 서버가 들어 있어요. 설치하면 내 PC에서 명령이 실행될 수 있으니 본문을 읽고
          설치하세요.
        </p>
      )}

      {terminal && slash ? (
        <>
          <div className="install-tabs" role="tablist" aria-label="설치 방법">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                {...tabProps(t.key)}
                className={'install-tab' + (tab === t.key ? ' active' : '')}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div
            {...panelProps('terminal')}
            hidden={tab !== 'terminal'}
            className="install-panel"
          >
            <CommandLine text={terminal} label="터미널 설치 명령" />
            <CopyButton text={terminal} label="명령 복사" primary onCopied={countInstall} />
            <p className="hint">터미널에 붙여 넣어 실행하세요. 설치한 스킬은 Claude Code를 다시 시작하면 적용돼요.</p>
          </div>

          <div
            {...panelProps('claude')}
            hidden={tab !== 'claude'}
            className="install-panel"
          >
            <ol className="install-steps">
              <li>
                <span className="install-step-label">설치 목록 추가</span>
                <CommandLine text={slash[0]} label="1단계 명령" />
                <CopyButton text={slash[0]} label="1단계 명령 복사" primary />
              </li>
              <li>
                <span className="install-step-label">스킬 설치</span>
                <CommandLine text={slash[1]} label="2단계 명령" />
                <CopyButton text={slash[1]} label="2단계 명령 복사" primary onCopied={countInstall} />
              </li>
            </ol>
            <p className="hint">
              Claude Code 입력창에 한 줄씩 붙여 넣어 실행하세요. 설치 목록을 이미 추가했다면 2단계만 하면 돼요. 설치한
              스킬은 Claude Code를 다시 시작하면 적용돼요.
            </p>
          </div>
        </>
      ) : (
        <p className="muted">설치 정보가 올바르지 않아 설치 명령을 만들 수 없어요.</p>
      )}
    </section>
  );
}

/** 명령 한 줄. 누르거나 초점이 오면 전체가 선택된다. */
function CommandLine({ text, label }: { text: string; label: string }) {
  return (
    <pre
      className="cmd install-cmd"
      tabIndex={0}
      aria-label={label}
      onFocus={(e) => selectAll(e.currentTarget)}
      onClick={(e) => selectAll(e.currentTarget)}
    >
      {text}
    </pre>
  );
}

function CopyButton({ text, label, primary, onCopied }: { text: string; label: string; primary?: boolean; onCopied?: () => void }) {
  const [copied, copy] = useCopy('복사하지 못했어요. 명령을 직접 선택해 복사해 주세요.');
  return (
    <button
      type="button"
      className={'btn btn-block install-copy' + (primary ? ' btn-primary' : '')}
      onClick={() => void copy(text).then((ok) => ok && onCopied?.())}
    >
      {copied ? <IconCheck size={18} /> : <IconCopy size={18} />}
      {copied ? '복사했어요' : label}
    </button>
  );
}
