import EmailField from '../components/EmailField';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export default function PasswordResetPage() {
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
    setBusy(true);
    setError('');
    try {
      const { login } = await api<{ login: string }>('/password-reset', 'POST', {
        email: fields.get('email'), emailCode: fields.get('emailCode'), password: fields.get('password'),
      });
      navigate('/login', { replace: true, state: { reset: login, from: state?.from } });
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
        <h1>비밀번호 찾기</h1>
        <p>가입할 때 인증한 이메일로 인증번호를 받아 새 비밀번호를 정해 주세요.</p>
        <form className="account-form" onSubmit={submit}>
          <EmailField disabled={busy} reset />
          <label>새 비밀번호
            <input className="input" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="8~128자" />
          </label>
          <label>새 비밀번호 확인
            <input className="input" name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="btn btn-primary" disabled={busy}>{busy ? '변경 중…' : '비밀번호 변경'}</button>
        </form>
        <p className="account-link"><Link to="/login" state={{ from: state?.from }} replace>로그인으로 돌아가기</Link></p>
        <p className="login-help">이메일을 등록하지 않았거나 회사 계정으로 가입했다면 관리자에게 문의하세요.</p>
      </section>
    </main>
  );
}
