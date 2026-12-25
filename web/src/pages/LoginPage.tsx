import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, oauthStartUrl, type Account } from '../lib/api';
import { useSettings } from '../lib/settings';
import '../styles/auth.css';

export default function LoginPage({ onLogin }: { onLogin: (user: Account) => void }) {
  const { state } = useLocation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const { oauthLabel } = useSettings();
  const from = typeof state?.from === 'string' && /^\/(?![\/\\])/.test(state.from) ? state.from : '/';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      onLogin(await api<Account>('/login', 'POST', Object.fromEntries(fields)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true">뜰</span>
          <span className="logo-text">코드뜰<small>codetteul</small></span>
        </div>
        <h1>로그인</h1>
        {state?.registered ? <p role="status" className="signup-success">회원가입이 완료됐어요. 새 계정으로 로그인해 주세요.</p> :
          state?.reset ? <p role="status" className="signup-success">비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.</p> :
          <p>동료들이 AI와 함께 만든 작업물을 만나보세요.</p>}
        {oauthLabel && (
          <>
            <a className="btn btn-primary btn-block oauth-login" href={oauthStartUrl(from)}>
              {oauthLabel}
            </a>
            <div className="auth-divider" role="separator">
              <span>또는 아이디와 비밀번호로</span>
            </div>
          </>
        )}
        <form className="account-form" onSubmit={submit}>
          <label>아이디<input className="input" name="login" defaultValue={state?.registered ?? state?.reset ?? ''} autoComplete="username" autoCapitalize="none" required maxLength={40} /></label>
          <label>비밀번호
            <span className="password-wrap">
              <input className="input" type={visible ? 'text' : 'password'} name="password" autoComplete="current-password" required maxLength={128} />
              <button type="button" aria-label="비밀번호 표시" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? '숨기기' : '보기'}</button>
            </span>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className={oauthLabel ? 'btn' : 'btn btn-primary'} disabled={busy}>{busy ? '로그인 중…' : '로그인'}</button>
        </form>
        <p className="account-link">아직 계정이 없으신가요? <Link to="/signup" state={{ from: state?.from }}>회원가입</Link></p>
        <p className="login-help">비밀번호를 잊으셨나요? <Link to="/password-reset" state={{ from: state?.from }}>비밀번호 찾기</Link></p>
      </section>
    </main>
  );
}
