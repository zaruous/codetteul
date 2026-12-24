import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Delta, Empty, ViewBar } from '../components/Bits';
import { IconChevronDown, IconChevronUp, IconExternal, IconStar } from '../components/Icons';
import { MarkdownView } from '../components/Markdown';
import { SkeletonRows } from '../components/Skeleton';
import { showToast } from '../data/store';
import { api } from '../lib/api';
import { fmtNum, timeAgo } from '../lib/format';
import '../styles/github.css';

/** GET /api/github-trending (server/src/github.rs) */
interface Repo {
  rank: number;
  /** 바로 앞 기록 날짜의 순위. 그날 없었으면 null */
  prevRank: number | null;
  /** 이 날짜까지 트렌딩에 오른 날 수 */
  days: number;
  fullName: string;
  url: string;
  description: string | null;
  language: string | null;
  languageColor: string | null;
  stars: number;
  forks: number;
  starsGained: number;
  themes: string[];
  summary: string | null;
  analysis: string | null;
  analysisBasis: string | null;
}
interface Board {
  enabled: boolean;
  date: string | null;
  prevDate: string | null;
  dates: string[];
  fetchedAt: number | null;
  repos: Repo[];
}

/** 분야 칩에 보여 줄 개수 */
const THEME_CHIPS = 8;

export default function GithubPage({ admin }: { admin: boolean }) {
  const [sp, setSp] = useSearchParams();
  const date = sp.get('date');
  const theme = sp.get('theme') ?? '';
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setError('');
    api<Board>(`/github-trending${date ? `?date=${encodeURIComponent(date)}` : ''}`)
      .then((b) => live && setBoard(b))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [date, tick]);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setSp(next, { replace: true });
  };

  // 분야: 이 날짜 목록에 많이 나온 순
  const themes = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of board?.repos ?? []) for (const t of r.themes) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).slice(0, THEME_CHIPS);
  }, [board]);
  const rows = useMemo(() => (board?.repos ?? []).filter((r) => !theme || r.themes.includes(theme)), [board, theme]);
  const max = Math.max(1, ...(board?.repos ?? []).map((r) => r.starsGained));

  async function refresh() {
    setBusy(true);
    try {
      const { count } = await api<{ count: number }>('/admin/github-trending/refresh', 'POST', {});
      showToast(`GitHub 트렌딩 ${fmtNum(count)}줄을 받아 왔어요.`);
      setTick((n) => n + 1);
    } catch (e) {
      showToast(e instanceof Error ? e.message : '받아 오지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  const latest = board?.dates[0];
  return (
    <div>
      <div className="page-head page-head-row">
        <div>
          <h1 className="gh-title">
            GitHub 트렌딩 <span className="badge badge-external">외부 자료</span>
          </h1>
          <p className="muted">
            GitHub 에서 하루 동안 스타를 많이 받은 저장소예요. 사내 작업물 순위와는 따로 매겨요.
            {board?.prevDate && ` 순위 변동은 ${board.prevDate} 기록과 비교했어요.`}
          </p>
        </div>
        <div className="gh-controls">
          {board && board.dates.length > 0 && (
            <label className="field-inline">
              <span>날짜</span>
              <select className="input" value={board.date ?? ''} onChange={(e) => update({ date: e.target.value === latest ? null : e.target.value })}>
                {board.date && !board.dates.includes(board.date) && <option value={board.date}>{board.date}</option>}
                {board.dates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                    {d === latest ? ' (최근)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {admin && board?.enabled && (
            <button type="button" className="btn btn-compact" onClick={refresh} disabled={busy}>
              {busy ? '받는 중…' : '지금 받아 오기'}
            </button>
          )}
        </div>
      </div>

      <p className="gh-note">
        밖에서 가져온 자료라 사내에서 검증하지 않았어요. 쓰기 전에 라이선스와 코드를 확인해 주세요. 한국어 정리는 AI 가 쓴 글이라 틀릴 수 있어요.
      </p>

      {error ? (
        <Empty>
          {error}{' '}
          <button type="button" className="btn btn-compact" onClick={() => setTick((n) => n + 1)}>
            다시 시도
          </button>
        </Empty>
      ) : !board ? (
        <SkeletonRows count={8} label="GitHub 트렌딩을 불러오는 중" />
      ) : board.repos.length === 0 ? (
        <Empty>
          {board.date && board.dates.length > 0
            ? `${board.date} 에는 받아 온 기록이 없어요. 다른 날짜를 골라 주세요.`
            : board.enabled
              ? '아직 받아 온 기록이 없어요. 잠시 뒤에 다시 열어 주세요.'
              : 'GitHub 트렌딩 받아 오기가 꺼져 있어요. 관리자에게 문의해 주세요.'}
          {admin && (
            <>
              {' '}
              <Link className="btn btn-compact" to="/admin/github">
                설정 열기
              </Link>
            </>
          )}
        </Empty>
      ) : (
        <>
          {themes.length > 1 && (
            <div className="gh-themes" role="group" aria-label="분야로 거르기">
              <button type="button" className={'chip' + (theme ? '' : ' active')} aria-pressed={!theme} onClick={() => update({ theme: null })}>
                전체 {fmtNum(board.repos.length)}
              </button>
              {themes.map(([name, n]) => (
                <button key={name} type="button" className={'chip' + (theme === name ? ' active' : '')} aria-pressed={theme === name} onClick={() => update({ theme: theme === name ? null : name })}>
                  {name} {n}
                </button>
              ))}
            </div>
          )}
          {rows.length === 0 ? (
            <Empty>
              이 날짜에는 '{theme}' 분야 저장소가 없어요.{' '}
              <button type="button" className="btn btn-compact" onClick={() => update({ theme: null })}>
                전체 보기
              </button>
            </Empty>
          ) : (
            <ol className="rank-list gh-list">
              {rows.map((r) => (
                <RepoRow key={r.fullName} repo={r} max={max} compared={!!board.prevDate} open={open === r.fullName} toggle={() => setOpen(open === r.fullName ? null : r.fullName)} />
              ))}
            </ol>
          )}
          {board.fetchedAt && <p className="muted gh-foot">마지막으로 받은 때: {timeAgo(new Date(board.fetchedAt * 1000).toISOString())}</p>}
        </>
      )}
    </div>
  );
}

function RepoRow({ repo: r, max, compared, open, toggle }: { repo: Repo; max: number; compared: boolean; open: boolean; toggle: () => void }) {
  const [owner, name] = r.fullName.split('/');
  const panel = `gh-detail-${r.rank}`;
  return (
    <li className="rank-item gh-item">
      <div className="gh-row">
        <span className="gh-rank" aria-label={`${r.rank}위`}>
          {r.rank}
        </span>
        <span className="gh-delta">{compared && <Delta delta={r.prevRank === null ? null : r.prevRank - r.rank} />}</span>
        <div className="gh-main">
          <a className="gh-name" href={r.url} target="_blank" rel="noopener noreferrer">
            <span className="gh-owner">{owner} /</span> <span className="rank-title">{name}</span>
            <IconExternal size={14} />
            <span className="sr-only">(새 창, GitHub)</span>
          </a>
          {(r.summary || r.description) && <p className="gh-summary">{r.summary || r.description}</p>}
          <div className="meta">
            {r.language && (
              <span className="meta-icon">
                <span className="gh-lang-dot" style={r.languageColor ? { background: r.languageColor } : undefined} aria-hidden="true" />
                {r.language}
              </span>
            )}
            {r.themes.slice(0, 3).map((t) => (
              <span key={t} className="type-tag">
                {t}
              </span>
            ))}
            {r.days > 1 && <span>{r.days}일째 트렌딩</span>}
          </div>
        </div>
        <div className="gh-stats">
          <ViewBar value={r.starsGained} max={max} label="받은 스타" />
          <div className="meta">
            <span className="meta-icon">
              <IconStar size={14} /> 전체 {fmtNum(r.stars)}
            </span>
            <span>포크 {fmtNum(r.forks)}</span>
          </div>
        </div>
      </div>
      {r.analysis && (
        <div className="gh-more">
          <button type="button" className="btn btn-ghost btn-compact" aria-expanded={open} aria-controls={panel} onClick={toggle}>
            {open ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
            {open ? '한국어 정리 접기' : '한국어 정리 보기'}
          </button>
          {open && (
            <div id={panel} className="gh-detail">
              <MarkdownView source={r.analysis} />
              {r.summary && r.description && <p className="muted gh-origin">원문 설명: {r.description}</p>}
              {r.analysisBasis && <p className="muted gh-origin">{r.analysisBasis} · AI 가 정리</p>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
