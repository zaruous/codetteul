import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { switchUser, useAppState, userById } from '../data/store';
import { IconChevronDown, IconPlus } from './Icons';

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onOutside();
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('keydown', k);
    };
  }, [onOutside]);
  return ref;
}

export function Header() {
  const s = useAppState();
  const me = userById(s, s.me);
  const [postOpen, setPostOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const postRef = useClickOutside(() => setPostOpen(false));
  const userRef = useClickOutside(() => setUserOpen(false));

  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link to="/" className="logo" aria-label="코드뜰 홈">
          <span className="logo-mark" aria-hidden="true">
            뜰
          </span>
          <span className="logo-text">
            코드뜰<small>codetteul</small>
          </span>
        </Link>

        <div className="header-actions">
          <div className="menu-anchor" ref={postRef}>
            <button className="btn btn-primary" aria-haspopup="menu" aria-expanded={postOpen} onClick={() => setPostOpen((o) => !o)}>
              <IconPlus size={18} />
              올리기
              <IconChevronDown size={16} />
            </button>
            {postOpen && (
              <div className="dropdown" role="menu">
                <Link role="menuitem" to="/new?tab=work" onClick={() => setPostOpen(false)}>
                  <strong>작업물</strong>
                  <span>AI와 함께 만든 결과물 공유</span>
                </Link>
                <Link role="menuitem" to="/new?tab=idea" onClick={() => setPostOpen(false)}>
                  <strong>아이디어</strong>
                  <span>있으면 좋을 도구 제안</span>
                </Link>
                <Link role="menuitem" to="/new?tab=drafts" onClick={() => setPostOpen(false)}>
                  <strong>임시 저장</strong>
                  <span>{s.drafts.length ? `저장한 글 ${s.drafts.length}개` : '저장한 글 없음'}</span>
                </Link>
              </div>
            )}
          </div>

          <div className="menu-anchor" ref={userRef}>
            <button className="avatar-btn" aria-haspopup="menu" aria-expanded={userOpen} aria-label={`${me.name} 메뉴`} onClick={() => setUserOpen((o) => !o)}>
              {me.name.slice(0, 1)}
            </button>
            {userOpen && (
              <div className="dropdown" role="menu">
                <div className="dropdown-head">
                  <strong>{me.name}</strong>
                  <span>{me.team}</span>
                </div>
                <div className="dropdown-sub">시안용: 다른 사람으로 보기</div>
                {s.users
                  .filter((u) => u.id !== s.me)
                  .map((u) => (
                    <button
                      key={u.id}
                      role="menuitem"
                      onClick={() => {
                        switchUser(u.id);
                        setUserOpen(false);
                      }}
                    >
                      <strong>{u.name}</strong>
                      <span>{u.team}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
