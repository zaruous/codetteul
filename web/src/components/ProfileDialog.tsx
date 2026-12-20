import EmailField from './EmailField';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, type Account } from '../lib/api';
import { showToast } from '../data/store';

interface Props {
  me: Account;
  close: () => void;
  saved: (user: Account) => void;
}

export default function ProfileDialog({ me, close, saved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [changePassword, setChangePassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (changePassword && data.get('newPassword') !== data.get('confirm')) {
      setError('새 비밀번호가 일치하지 않아요.');
      e.currentTarget.querySelector<HTMLInputElement>('[name=confirm]')?.focus();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const user = await api<Account>('/me', 'PUT', {
        name: data.get('name'),
        team: data.get('team'),
        ...(data.has('emailCode') && { email: data.get('email'), emailCode: data.get('emailCode') }),
        ...(changePassword && {
          currentPassword: data.get('currentPassword'),
          newPassword: data.get('newPassword'),
        }),
      });
      saved(user);
      close();
      showToast(changePassword ? '내 정보와 비밀번호를 변경했어요.' : '내 정보를 저장했어요.');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="account-dialog" aria-labelledby="profile-title"
      onCancel={e => busy ? e.preventDefault() : close()}>
      <h2 id="profile-title">내 정보 설정</h2>
      <form className="account-form" onSubmit={submit}>
        <label>아이디<input className="input" autoComplete="username" value={me.login} readOnly /></label>
        <label>이름<input className="input" name="name" defaultValue={me.name} maxLength={40} required autoFocus /></label>
        <label>팀 (선택)<input className="input" name="team" defaultValue={me.team} maxLength={80} /></label>
        <EmailField current={me.email} disabled={busy} />
        {me.password === false ? (
          <small>회사 계정으로 로그인하는 계정이라 비밀번호가 없어요. 비밀번호 로그인도 쓰려면 관리자에게 요청해 주세요.</small>
        ) : (
          <button className="btn btn-outline-accent" type="button" disabled={busy} aria-expanded={changePassword}
            onClick={() => { setChangePassword(!changePassword); setError(''); }}>
            {changePassword ? '비밀번호 변경 취소' : '비밀번호 변경'}
          </button>
        )}
        {changePassword && <>
          <label>현재 비밀번호
            <input className="input" name="currentPassword" type="password" autoComplete="current-password" required />
          </label>
          <label>새 비밀번호
            <input className="input" name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="8~128자" />
          </label>
          <label>새 비밀번호 확인
            <input className="input" name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
            <small>변경하면 다른 기기에서 로그아웃됩니다.</small>
          </label>
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="account-options">
          <button type="button" className="btn" disabled={busy} onClick={close}>취소</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
        </div>
      </form>
    </dialog>
  );
}
