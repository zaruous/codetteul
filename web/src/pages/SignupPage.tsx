import EmailField from '../components/EmailField';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export default function SignupPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    if (fields.get('password') !== fields.get('confirm')) {
      setError('비밀번호가 일치하지 않아요. 다시 확인해 주세요.');
      e.currentTarget.querySelector<HTMLInputElement>('[name=confirm]')?.focus();
      return;
    }
    const login = String(fields.get('login')).trim();
    setBusy(true);
    setError('');
    try {
      await api('/signup', 'POST', {
        email: fields.get('email'), emailCode: fields.get('emailCode'),
        login, name: fields.get('name'), team: fields.get('team'), password: fields.get('password'),
      });
      navigate('/login', { replace: true, state: { registered: login, from: state?.from } });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card signup-card">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true">뜰</span>
          <span className="logo-text">코드뜰<small>codetteul</small></span>
        </div>
        <h1>회원가입</h1>
        <form className="account-form" onSubmit={submit}>
          <label>아이디
            <input className="input" name="login" autoComplete="username" autoCapitalize="none" required minLength={3} maxLength={40} />
            <small>영문 소문자, 숫자, 점(.), 밑줄(_), 하이픈(-)으로 3~40자</small>
          </label>
          <label>이름<input className="input" name="name" autoComplete="name" required maxLength={40} /></label>
          <label>팀 (선택)<input className="input" name="team" autoComplete="organization" maxLength={80} /></label>
          <EmailField disabled={busy} />
          <label>비밀번호
            <input className="input" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="8~128자" />
          </label>
          <label>비밀번호 확인
            <input className="input" name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="btn btn-primary" disabled={busy}>{busy ? '가입 중…' : '회원가입'}</button>
        </form>
        <p className="account-link">이미 계정이 있으신가요? <Link to="/login" state={{ from: state?.from }} replace>로그인</Link></p>
      </section>
    </main>
  );
}
