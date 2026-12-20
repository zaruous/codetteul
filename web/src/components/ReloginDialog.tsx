import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, oauthStartUrl, type Account } from '../lib/api';
import { useSettings } from '../lib/settings';
import '../styles/auth.css';

interface Props {
  me: Account;
  /** 다시 로그인했을 때 (같은 사람인지는 부르는 쪽이 판단) */
  onLogin: (user: Account) => void;
  /** 다른 계정으로 로그인 (로그인 화면으로) */
  onLeave: () => void;
}

/**
 * 세션이 만료됐을 때 보던 화면 위에 띄우는 다시 로그인 창.
 * 닫기(Esc)는 막는다. 로그인하거나 "다른 계정으로 로그인"을 골라야 한다.
 */
export default function ReloginDialog({ me, onLogin, onLeave }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const popup = useRef<Window | null>(null);
  const { oauthLabel } = useSettings();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [visible, setVisible] = useState(false);
  const canPassword = me.password !== false;

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // 아이디 칸은 고정이라, 비밀번호 칸(없으면 회사 계정 버튼)에 바로 초점을 둔다.
    dialog.querySelector<HTMLElement>('[name=password], .relogin-oauth button')?.focus();
    return () => {
      dialog.close();
      popup.current?.close();
    };
  }, []);

  // 회사 계정 로그인 창이 끝나면 알려 준다(oauth.rs 의 결과 화면).
  useEffect(() => {
    async function onMessage(e: MessageEvent) {
      if (e.origin !== location.origin || e.source !== popup.current || e.data?.type !== 'codetteul-login') return;
      setWaiting(false);
      if (!e.data.ok) {
        setError(String(e.data.message || '로그인하지 못했어요.'));
        return;
      }
      try {
        onLogin(await api<Account>('/me', 'GET', undefined, { relogin: false }));
      } catch (err) {
        setError((err as Error).message);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onLogin]);

  // 사용자가 로그인 창을 그냥 닫으면 기다림을 푼다.
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => {
      if (!popup.current?.closed) return;
      setWaiting(false);
      // 인증 서버 설정에 따라 opener 가 끊겨 알림이 오지 않을 수 있어, 닫히면 한 번 확인한다.
      api<Account>('/me', 'GET', undefined, { relogin: false }).then(onLogin, () => {});
    }, 700);
    return () => window.clearInterval(t);
  }, [waiting, onLogin]);

  function openPopup() {
    setError('');
    setBlocked(false);
    const w = 520;
    const h = 680;
    const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
    const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
    const win = window.open(oauthStartUrl('/', true), 'codetteul-login', `popup,width=${w},height=${h},left=${left},top=${top}`);
    if (!win) {
      setBlocked(true);
      return;
    }
    popup.current = win;
    win.focus();
    setWaiting(true);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      onLogin(await api<Account>('/login', 'POST', { login: me.login, password: fields.get('password') }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      e.currentTarget?.querySelector<HTMLInputElement>('[name=password]')?.select();
    }
  }

  const here = location.pathname + location.search + location.hash;

  return (
    <dialog ref={ref} className="account-dialog relogin-dialog" aria-labelledby="relogin-title" aria-describedby="relogin-desc" onCancel={(e) => e.preventDefault()}>
      <h2 id="relogin-title">로그인이 만료됐어요</h2>
      <p id="relogin-desc" className="relogin-desc">
        보던 화면과 적던 내용은 그대로 있어요. <strong>{me.name}</strong>({me.login}) 님으로 다시 로그인하면 이어서 할 수 있어요.
      </p>

      {oauthLabel && (
        <div className="relogin-oauth">
          <button type="button" className="btn btn-primary btn-block" onClick={openPopup} disabled={busy}>
            {waiting ? '로그인 창을 다시 열기' : oauthLabel}
          </button>
          {waiting && (
            <p className="relogin-wait" role="status">
              새 창에서 로그인을 마쳐 주세요. 끝나면 이 창이 저절로 닫혀요.
            </p>
          )}
          {blocked && (
            <p className="relogin-blocked" role="alert">
              브라우저가 로그인 창을 막았어요. 팝업을 허용하고 다시 누르거나 <a href={oauthStartUrl(here)}>이 화면에서 로그인</a>해 주세요. 이 화면에서 로그인하면 저장하지 않은
              내용은 사라질 수 있어요.
            </p>
          )}
        </div>
      )}

      {oauthLabel && canPassword && (
        <div className="auth-divider" role="separator">
          <span>또는 비밀번호로</span>
        </div>
      )}

      {canPassword && (
        <form className="account-form relogin-form" onSubmit={submit}>
          <label>
            아이디
            <input className="input" name="login" value={me.login} readOnly autoComplete="username" />
          </label>
          <label>
            비밀번호
            <span className="password-wrap">
              <input className="input" type={visible ? 'text' : 'password'} name="password" autoComplete="current-password" required maxLength={128} />
              <button type="button" aria-label="비밀번호 표시" aria-pressed={visible} onClick={() => setVisible(!visible)}>
                {visible ? '숨기기' : '보기'}
              </button>
            </span>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className={oauthLabel ? 'btn' : 'btn btn-primary'} disabled={busy}>
            {busy ? '로그인 중…' : '비밀번호로 로그인'}
          </button>
        </form>
      )}
      {!canPassword && error && (
        <p role="alert" className="relogin-error">
          {error}
        </p>
      )}

      <p className="relogin-leave">
        <button type="button" className="btn-link" onClick={onLeave} disabled={busy}>
          다른 계정으로 로그인
        </button>
      </p>
    </dialog>
  );
}
