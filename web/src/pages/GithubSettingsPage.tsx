import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AdminTabs } from '../components/AdminTabs';
import { showToast } from '../data/store';
import { api } from '../lib/api';
import { fmtNum, timeAgo } from '../lib/format';
import { reloadSettings } from '../lib/settings';
import '../styles/github.css';

/** GET·PUT·DELETE /api/admin/github-trending/settings (server/src/github.rs) */
interface View {
  enabled: boolean;
  /** 가린 주소. 서버는 전체 주소를 돌려주지 않는다. */
  feedUrl: string | null;
  refreshMinutes: number;
  /** 이 화면에서 저장한 값이 있는지 (없으면 서버 설정 파일 값 그대로) */
  overridden: boolean;
  last: { at: number; ok: boolean; count: number; message: string } | null;
}

const PATH = '/admin/github-trending/settings';

export default function GithubSettingsPage() {
  const [view, setView] = useState<View>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [url, setUrl] = useState('');
  const [minutes, setMinutes] = useState('60');
  const timer = useRef<number | undefined>(undefined);

  function apply(v: View) {
    setView(v);
    setEnabled(v.enabled);
    setMinutes(String(v.refreshMinutes));
    setUrl('');
  }
  const load = () => api<View>(PATH).then(apply, (e: Error) => setError(e.message));
  /** 저장하면 서버가 바로 피드를 받으므로 조금 뒤 결과만 다시 읽는다(입력칸은 건드리지 않는다). */
  const later = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => api<View>(PATH).then((v) => setView(v), () => {}), 4000);
  };
  useEffect(() => {
    void load();
    return () => window.clearTimeout(timer.current);
  }, []);

  async function run(work: () => Promise<View>, done: string, wait = true) {
    setBusy(true);
    try {
      apply(await work());
      reloadSettings();
      showToast(done);
      if (wait) later();
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    const body = { enabled, refreshMinutes: Number(minutes), ...(url.trim() ? { feedUrl: url.trim() } : {}) };
    void run(() => api<View>(PATH, 'PUT', body), enabled ? '저장했어요. 지금 피드를 받아 와요.' : '저장했어요. GitHub 게시판을 껐어요.', enabled);
  }

  async function refreshNow() {
    setBusy(true);
    try {
      const { count } = await api<{ count: number }>('/admin/github-trending/refresh', 'POST', {});
      showToast(`GitHub 트렌딩 ${fmtNum(count)}줄을 받아 왔어요.`);
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
      api<View>(PATH).then((v) => setView(v), () => {});
    }
  }

  return (
    <section className="users-page">
      <AdminTabs />
      <div className="users-heading">
        <div>
          <small>관리자</small>
          <h1>GitHub 트렌딩 설정</h1>
        </div>
        {view?.enabled && (
          <Link className="btn" to="/github">
            게시판 보기
          </Link>
        )}
      </div>
      <p className="category-help">
        밖에서 모은 GitHub 트렌딩 RSS 를 받아 GitHub 게시판에 보여 줘요. 여기서 저장한 값은 서버 설정 파일보다 먼저 적용되고, 저장하면 서버를 다시 켜지 않아도 바로 반영돼요.
      </p>

      {error ? (
        <p role="alert">
          {error}{' '}
          <button type="button" className="btn btn-compact" onClick={() => { setError(''); void load(); }}>
            다시 시도
          </button>
        </p>
      ) : !view ? (
        <p className="muted" aria-busy="true">설정을 불러오는 중…</p>
      ) : (
        <>
          <form className="account-form gh-settings" onSubmit={save}>
            <label className="check">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              GitHub 게시판 켜기
            </label>
            <small className="gh-settings-sub">켜면 메뉴에 GitHub 가 보이고, 아래 주소를 주기적으로 받아 와요.</small>

            <label>
              피드 주소
              <input
                className="input mono"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={view.feedUrl ? '바꿀 때만 새 주소를 넣어 주세요' : 'https://…/feed/<토큰>/trending.xml'}
                maxLength={2000}
                autoComplete="off"
                spellCheck={false}
                aria-describedby="gh-url-help"
              />
              <small id="gh-url-help">
                {view.feedUrl ? (
                  <>
                    지금 주소: <code className="mono">{view.feedUrl}</code> · 비워 두면 그대로 둬요.
                  </>
                ) : (
                  '아직 주소가 없어요.'
                )}{' '}
                주소 속 토큰이 열쇠라서 저장한 뒤에는 가려서만 보여 줘요.
              </small>
            </label>

            <label>
              다시 받는 간격(분)
              <input className="input" type="number" inputMode="numeric" min={5} max={1440} required value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-describedby="gh-min-help" />
              <small id="gh-min-help">5~1440분. 보내는 쪽 피드는 10분마다 바뀌어요.</small>
            </label>

            <div className="gh-settings-actions">
              <button className="btn btn-primary" disabled={busy}>
                {busy ? '처리 중…' : '저장'}
              </button>
              <button type="button" className="btn" disabled={busy || !view.enabled} onClick={refreshNow}>
                지금 받아 오기
              </button>
              {view.overridden && (
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run(() => api<View>(PATH, 'DELETE'), '서버 설정 파일 값으로 되돌렸어요.')}>
                  설정 파일 값으로 되돌리기
                </button>
              )}
            </div>
          </form>

          <section className="gh-settings-status" aria-labelledby="gh-last-h">
            <h2 id="gh-last-h">마지막으로 받은 결과</h2>
            {!view.last ? (
              <p className="muted">{view.enabled ? '아직 받은 기록이 없어요. 잠시 뒤에 다시 열어 주세요.' : '게시판이 꺼져 있어 받지 않고 있어요.'}</p>
            ) : view.last.ok ? (
              <p>
                {timeAgo(new Date(view.last.at * 1000).toISOString())} · {fmtNum(view.last.count)}줄을 받았어요.
              </p>
            ) : (
              <p role="alert">
                {timeAgo(new Date(view.last.at * 1000).toISOString())} · 받지 못했어요: {view.last.message}
              </p>
            )}
            <p className="muted">{view.overridden ? '이 화면에서 저장한 값을 쓰고 있어요.' : '서버 설정 파일 값을 그대로 쓰고 있어요.'}</p>
          </section>
        </>
      )}
    </section>
  );
}
