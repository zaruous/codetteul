import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AdminTabs } from '../components/AdminTabs';
import { IconChevronDown, IconChevronUp } from '../components/Icons';
import { DIVISIONS, loadTypes, setTypes, typesOf, useTypes } from '../data/categories';
import { showToast } from '../data/store';
import type { Division, TypeDef } from '../data/types';
import { api } from '../lib/api';

/** 열린 대화상자: 새 분류(구분만 정해진 상태) 또는 기존 분류 이름 변경 */
type Editing = { division: Division; type?: TypeDef };

export default function CategoriesPage() {
  useTypes();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);

  // 다른 관리자가 바꿨을 수 있으니 들어올 때 새로 받는다.
  useEffect(() => { loadTypes().catch((e: Error) => showToast(e.message)); }, []);

  async function send(path: string, method: string, body: unknown, done: string) {
    setBusy(true);
    try {
      setTypes(await api<TypeDef[]>(path, method, body));
      showToast(done);
      return true;
    } catch (e) {
      showToast((e as Error).message);
      if ((e as Error).name === '409') void loadTypes();
      return false;
    } finally {
      setBusy(false);
    }
  }

  function move(division: Division, index: number, by: -1 | 1) {
    const codes = typesOf(division, true).map((t) => t.code);
    [codes[index], codes[index + by]] = [codes[index + by], codes[index]];
    void send('/admin/categories', 'PUT', { division, codes }, '순서를 바꿨어요.');
  }

  function toggle(t: TypeDef) {
    void send(`/admin/categories/${t.code}`, 'PUT', { name: t.name, active: !t.active },
      t.active ? `'${t.name}' 분류를 숨겼어요.` : `'${t.name}' 분류를 다시 보여요.`);
  }

  return (
    <section className="users-page">
      <AdminTabs />
      <div className="users-heading">
        <div><small>관리자</small><h1>분류 관리</h1></div>
      </div>
      <p className="category-help">
        업무용·비업무용 아래의 유형을 관리해요. 순서는 메뉴와 올리기 화면에 그대로 보여요.
        코드는 주소와 랭킹에 쓰여서 만든 뒤에는 바꿀 수 없고, 분류는 지우는 대신 숨겨요.
        숨긴 분류는 새 글에서 고를 수 없지만 이미 단 작업물에는 그대로 보여요.
      </p>
      {(Object.keys(DIVISIONS) as Division[]).map((d) => {
        const list = typesOf(d, true);
        return (
          <section key={d} className="category-group" aria-labelledby={`cat-${d}`}>
            <div className="category-group-head">
              <h2 id={`cat-${d}`}>{DIVISIONS[d]} <span className="muted">{list.length}개</span></h2>
              <button className="btn" onClick={() => setEditing({ division: d })}>분류 추가</button>
            </div>
            <ol className="category-list">
              {list.map((t, i) => (
                <li key={t.code} className={t.active ? undefined : 'category-hidden'}>
                  <span className="category-order">{i + 1}</span>
                  <div className="category-name">
                    <strong>{t.name}</strong>
                    <code className="mono">{t.code}</code>
                  </div>
                  <span className={t.active ? 'account-active' : 'account-disabled'}>{t.active ? '보임' : '숨김'}</span>
                  <div className="category-actions">
                    <button className="icon-btn bordered" disabled={busy || i === 0} onClick={() => move(d, i, -1)} aria-label={`${t.name} 위로`}>
                      <IconChevronUp />
                    </button>
                    <button className="icon-btn bordered" disabled={busy || i === list.length - 1} onClick={() => move(d, i, 1)} aria-label={`${t.name} 아래로`}>
                      <IconChevronDown />
                    </button>
                    <button className="btn" disabled={busy} onClick={() => setEditing({ division: d, type: t })} aria-label={`${t.name} 이름 변경`}>이름 변경</button>
                    <button className="btn" disabled={busy} onClick={() => toggle(t)} aria-label={`${t.name} ${t.active ? '숨기기' : '보이기'}`}>
                      {t.active ? '숨기기' : '보이기'}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      {editing && <CategoryDialog editing={editing} close={() => setEditing(null)} saved={() => setEditing(null)} />}
    </section>
  );
}

function CategoryDialog({ editing, close, saved }: { editing: Editing; close: () => void; saved: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { division, type } = editing;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name')).trim();
    setBusy(true);
    setError('');
    try {
      const list = type
        ? await api<TypeDef[]>(`/admin/categories/${type.code}`, 'PUT', { name, active: type.active })
        : await api<TypeDef[]>('/admin/categories', 'POST', { division, name, code: String(data.get('code')).trim() });
      setTypes(list);
      showToast(type ? '이름을 바꿨어요.' : `'${name}' 분류를 추가했어요.`);
      saved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <dialog className="account-dialog" ref={ref} aria-labelledby="cat-edit-title" onCancel={(e) => (busy ? e.preventDefault() : close())}>
      <h2 id="cat-edit-title">{type ? '분류 이름 변경' : `${DIVISIONS[division]} 분류 추가`}</h2>
      <form className="account-form" onSubmit={submit}>
        <label>이름<input className="input" name="name" defaultValue={type?.name} required maxLength={20} autoFocus />
          <small>같은 구분 안에서 겹치지 않게 1~20자</small>
        </label>
        <label>코드<input className="input mono" name="code" defaultValue={type?.code} readOnly={!!type} required minLength={2} maxLength={30}
          pattern="[a-z0-9]+(-[a-z0-9]+)*" autoCapitalize="none" spellCheck={false} />
          <small>{type ? '코드는 만든 뒤 바꿀 수 없어요.' : `주소에 쓰여요(/${division}/코드). 영문 소문자, 숫자, 하이픈 2~30자`}</small>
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
