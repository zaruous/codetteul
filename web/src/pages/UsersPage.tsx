import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, type Account } from '../lib/api';
import { showToast } from '../data/store';
import { AdminTabs } from '../components/AdminTabs';

const blank: Account = { id: '', login: '', email: null, name: '', team: '', admin: false, active: true };

export default function UsersPage({ me, openSettings }: { me: Account; openSettings: () => void }) {
  const [users, setUsers] = useState<Account[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Account | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      setUsers(await api<Account[]>('/admin/users'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const filtered = users.map(u => u.id === me.id ? me : u).filter(u =>
    (!status || (status === 'active' ? u.active : !u.active)) &&
    [u.login, u.name, u.team, u.email ?? ''].some(v => v.toLowerCase().includes(query.trim().toLowerCase()))
  );

  return (
    <section className="users-page">
      <AdminTabs />
      <div className="users-heading">
        <div><small>관리자</small><h1>사용자 관리</h1></div>
        <button className="btn btn-primary" onClick={() => setEditing(blank)}>사용자 추가</button>
      </div>
      <div className="user-filters">
        <input type="search" className="input" aria-label="사용자 검색" placeholder="이름, 아이디, 팀, 이메일 검색" value={query} onChange={e => setQuery(e.target.value)} />
        <select className="input" aria-label="계정 상태" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">전체 상태</option><option value="active">활성</option><option value="disabled">비활성</option>
        </select>
      </div>
      {loading ? <p>불러오는 중…</p> : error ? <p role="alert">{error} <button className="btn" onClick={load}>다시 시도</button></p> :
        <>
          <p aria-live="polite">전체 {users.length}명 중 {filtered.length}명</p>
          <ul className="user-list">
            {filtered.map(u => (
              <li key={u.id}>
                <div><strong>{u.name}{u.id === me.id && ' (나)'}</strong><small>{u.login}</small><small>{u.email ?? '이메일 미등록'}</small></div>
                <span>{u.team || '팀 미지정'}</span>
                <span>{u.admin ? '관리자' : '일반 사용자'}</span>
                <span className={u.active ? 'account-active' : 'account-disabled'}>{u.active ? '활성' : '비활성'}</span>
                <button className="btn" aria-label={u.login + ' 수정'} onClick={() => u.id === me.id ? openSettings() : setEditing(u)}>수정</button>
              </li>
            ))}
          </ul>
          {!filtered.length && <p>조건에 맞는 사용자가 없어요.</p>}
        </>}
      {editing && <AccountDialog user={editing} close={() => setEditing(null)}
        saved={(user) => {
          setEditing(null);
          if (!user.id) { setQuery(''); setStatus(''); }
          showToast(user.id ? '사용자 정보를 수정했어요.' : '사용자를 추가했어요.');
          void load();
        }} />}
    </section>
  );
}

function AccountDialog({ user, close, saved }: {
  user: Account; close: () => void; saved: (account: Account) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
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
    const password = String(data.get('password'));
    const account = {
      ...user,
      login: String(data.get('login')).trim(),
      name: String(data.get('name')).trim(),
      team: String(data.get('team')).trim(),
      admin: data.get('role') === 'admin',
      active: data.get('status') === 'active',
    };
    setBusy(true);
    setError('');
    try {
      await api('/admin/users' + (user.id ? '/' + user.id : ''), user.id ? 'PUT' : 'POST', { ...account, password });
      saved(account);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog className="account-dialog" ref={ref} aria-labelledby="edit-title" onCancel={e => busy ? e.preventDefault() : close()}>
      <h2 id="edit-title">{user.id ? '사용자 수정' : '사용자 추가'}</h2>
      <form className="account-form" onSubmit={submit}>
        <label>아이디<input className="input" name="login" defaultValue={user.login} readOnly={!!user.id} required minLength={3} maxLength={40} autoCapitalize="none" />
          {!user.id && <small>영문 소문자, 숫자, 점(.), 밑줄(_), 하이픈(-) 3~40자</small>}
        </label>
        <label>이름<input className="input" name="name" defaultValue={user.name} required maxLength={40} /></label>
        <label>팀 (선택)<input className="input" name="team" defaultValue={user.team} maxLength={80} /></label>
        <div className="account-options">
          <label>권한<select name="role" className="input" defaultValue={user.admin ? 'admin' : 'user'}>
            <option value="user">일반 사용자</option><option value="admin">관리자</option>
          </select></label>
          <label>상태<select name="status" className="input" defaultValue={user.active ? 'active' : 'disabled'}>
            <option value="active">활성</option><option value="disabled">비활성</option>
          </select></label>
        </div>
        <label>{user.id ? '새 비밀번호 (선택)' : '초기 비밀번호'}
          <input type="password" className="input" name="password" autoComplete="new-password" minLength={8} maxLength={128} required={!user.id} placeholder="8~128자" />
          {user.id && <small>비밀번호를 변경하면 해당 계정의 모든 기기에서 로그아웃됩니다.</small>}
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="account-options">
          <button type="button" className="btn" disabled={busy} onClick={close}>취소</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
        </div>
      </form>
    </dialog>
  );
}
