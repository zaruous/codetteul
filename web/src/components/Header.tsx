import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { reviewCount, useAppState, userById } from '../data/store';
import { IconChevronDown, IconPlus, IconSearch } from './Icons';
import { CommandPalette } from './CommandPalette';
import { SearchSuggest } from './SearchSuggest';
import { ShortcutHelp } from './ShortcutHelp';
import { NoticeBell } from './NoticeBell';
import { personPath } from './PersonLink';
import { isPaletteKey, otherDialogOpen, plainKeyOk } from '../lib/hotkeys';
import { setTheme, THEMES, useTheme } from '../lib/theme';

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

export function Header({ admin, logout, openSettings }: { admin: boolean; logout: () => void; openSettings: () => void }) {
  const s = useAppState();
  const me = userById(s, s.me);
  const [postOpen, setPostOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const theme = useTheme();
  const postRef = useClickOutside(() => setPostOpen(false));
  const userRef = useClickOutside(() => setUserOpen(false));
  const { pathname } = useLocation();
  const [sp] = useSearchParams();
  const urlQuery = pathname === '/search' ? (sp.get('q') ?? '') : '';
  const [query, setQuery] = useState(urlQuery);
  const searchRef = useRef<HTMLInputElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  useEffect(() => setQuery(urlQuery), [urlQuery]);

  // 단축키: '/' 검색창으로, '?' 도움말 (입력 중·한글 조합 중 제외), Ctrl+K(⌘K) 명령 팔레트(입력 중에도)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (isPaletteKey(e)) {
        if (otherDialogOpen()) return;
        e.preventDefault();
        setHelpOpen(false);
        setPaletteOpen((o) => !o);
        return;
      }
      if ((e.key !== '/' && e.key !== '?') || !plainKeyOk(e)) return;
      if (e.key === '?') {
        e.preventDefault();
        setPaletteOpen(false);
        setHelpOpen((o) => !o);
        return;
      }
      if (document.querySelector('dialog[open]')) return;
      const box = searchRef.current;
      if (!box || box.offsetParent === null) return;
      e.preventDefault();
      box.focus();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

        <SearchSuggest query={query} setQuery={setQuery} inputRef={searchRef} />

        <div className="header-actions">
          <Link to="/search" className="icon-btn search-mobile" aria-label="검색">
            <IconSearch size={20} />
          </Link>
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

          <NoticeBell />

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
                <Link role="menuitem" to={personPath(s.me)} onClick={() => setUserOpen(false)}>
                  <strong>내 페이지</strong>
                  <span>내 작업물·아이디어, 공감한 아이디어</span>
                </Link>
                <Link role="menuitem" to="/notifications" onClick={() => setUserOpen(false)}>
                  <strong>알림</strong>
                  <span>댓글, 아이디어 진행 소식</span>
                </Link>
                <button role="menuitem" aria-haspopup="dialog" onClick={() => { setUserOpen(false); openSettings(); }}>
                  <strong>내 정보 설정</strong>
                  <span>기본 정보 및 비밀번호 변경</span>
                </button>
                <button role="menuitem" aria-haspopup="dialog" aria-keyshortcuts="?" onClick={() => { setUserOpen(false); setHelpOpen(true); }}>
                  <strong>키보드 단축키</strong>
                  <span>/ 검색, ? 도움말, 명령 팔레트</span>
                </button>
                <div className="dropdown-sub dropdown-section" id="theme-pick-label" role="presentation">테마</div>
                <div className="theme-pick" role="group" aria-labelledby="theme-pick-label">
                  {THEMES.map((t) => (
                    <button key={t.key} role="menuitemradio" aria-checked={theme === t.key} title={t.desc} onClick={() => setTheme(t.key)}>
                      <i className="theme-swatch" style={{ '--sw-a': t.swatch[0], '--sw-b': t.swatch[1] } as CSSProperties} aria-hidden="true" />
                      {t.label}
                    </button>
                  ))}
                </div>
                {admin && (
                  <>
                    <div className="dropdown-sub dropdown-section" role="presentation">관리자</div>
                    <Link role="menuitem" to="/admin/users" onClick={() => setUserOpen(false)}>
                      <strong>사용자 관리</strong>
                      <span>계정 추가, 권한·상태 변경</span>
                    </Link>
                    <Link role="menuitem" to="/admin/categories" onClick={() => setUserOpen(false)}>
                      <strong>분류 관리</strong>
                      <span>유형 추가, 이름·순서 변경, 숨김</span>
                    </Link>
                    <Link role="menuitem" to="/admin/posts" onClick={() => setUserOpen(false)}>
                      <strong>게시물 관리{reviewCount(s) ? ` (${reviewCount(s)})` : ''}</strong>
                      <span>비공개 글, 재검토 요청 처리</span>
                    </Link>
                    <Link role="menuitem" to="/admin/trends" onClick={() => setUserOpen(false)}>
                      <strong>인기 트렌드 내보내기</strong>
                      <span>기간별 인기 순위를 엑셀로 받기</span>
                    </Link>
                    <Link role="menuitem" to="/admin/github" onClick={() => setUserOpen(false)}>
                      <strong>GitHub 트렌딩 설정</strong>
                      <span>피드 주소, 받는 간격, 켜고 끄기</span>
                    </Link>
                  </>
                )}
                <button role="menuitem" onClick={() => { setUserOpen(false); logout(); }}>
                  <strong>로그아웃</strong>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {paletteOpen && <CommandPalette admin={admin} close={() => setPaletteOpen(false)} />}
      {helpOpen && <ShortcutHelp close={() => setHelpOpen(false)} />}
    </header>
  );
}
