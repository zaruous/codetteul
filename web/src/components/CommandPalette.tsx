/*
 * 명령 팔레트(Ctrl+K, 맥은 ⌘K).
 * 위: 이동 명령(관리자 화면은 관리자에게만), 아래: 맞는 작업물·아이디어 상위 5개 + 전체 결과 보기.
 * 입력 칸은 combobox, 목록은 listbox(묶음은 group). ↑↓ 로 고르고 Enter 로 연다. Esc·바깥 누르기로 닫는다.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { reviewCount, useAppState } from '../data/store';
import { quickSearch, searchPath, terms, type QuickHit } from '../lib/search';
import { stepIndex } from '../lib/hotkeys';
import { IconBell, IconBox, IconChart, IconFile, IconLayers, IconPlus, IconSearch } from './Icons';
import { personPath } from './PersonLink';
import '../styles/palette.css';

function Line({ children }: { children: ReactNode }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}
const IconBulb = () => (
  <Line>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
  </Line>
);
const IconUser = () => (
  <Line>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
  </Line>
);
const IconShield = () => (
  <Line>
    <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
  </Line>
);

/** 미리보기 줄 앞 아이콘(작업물: 문서, 아이디어: 전구) */
export function HitIcon({ kind }: { kind: QuickHit['kind'] }) {
  return <span className="palette-icon" aria-hidden="true">{kind === 'work' ? <IconFile size={16} /> : <IconBulb />}</span>;
}

interface Command {
  label: string;
  hint: string;
  path: string;
  icon: ReactNode;
  /** 찾을 때 함께 보는 말 */
  keywords: string;
}

type Item = { type: 'cmd'; cmd: Command } | { type: 'hit'; hit: QuickHit } | { type: 'all' };

const norm = (s: string) => s.normalize('NFC').toLowerCase();

export function CommandPalette({ admin, close }: { admin: boolean; close: () => void }) {
  const s = useAppState();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const navigated = useRef(false);

  useEffect(() => {
    const dialog = ref.current!;
    const prev = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      // 이동하지 않고 닫았을 때만 원래 자리로 초점을 돌려준다(화면이 바뀌면 그 화면에 맡긴다)
      if (prev?.isConnected && !navigated.current) prev.focus();
    };
  }, []);

  const commands = useMemo<Command[]>(() => {
    const list: Command[] = [
      { label: '트렌딩', hint: '홈, 인기 순위', path: '/', icon: <IconChart size={16} />, keywords: '홈 인기 순위 trending home' },
      { label: '업무용', hint: '업무용 작업물 목록', path: '/work', icon: <IconBox size={16} />, keywords: '작업물 업무 work' },
      { label: '비업무용', hint: '비업무용 작업물 목록', path: '/nonwork', icon: <IconLayers size={16} />, keywords: '작업물 비업무 nonwork' },
      { label: '아이디어', hint: '제안·요청 아이디어 목록', path: '/ideas', icon: <IconBulb />, keywords: '아이디어 제안 요청 idea' },
      { label: '올리기', hint: '작업물·아이디어 새로 쓰기', path: '/new', icon: <IconPlus size={16} />, keywords: '올리기 새 글 쓰기 작성 new' },
      { label: '알림', hint: '댓글, 아이디어 진행 소식', path: '/notifications', icon: <IconBell size={16} />, keywords: '알림 소식 notification' },
      { label: '내 페이지', hint: '내 작업물·아이디어', path: personPath(s.me), icon: <IconUser />, keywords: '내 페이지 프로필 마이 me profile' },
    ];
    if (admin) {
      const n = reviewCount(s);
      list.push(
        { label: '사용자 관리', hint: '관리자 · 계정 추가, 권한·상태 변경', path: '/admin/users', icon: <IconShield />, keywords: '관리자 사용자 계정 admin users' },
        { label: '분류 관리', hint: '관리자 · 유형 추가, 이름·순서 변경', path: '/admin/categories', icon: <IconShield />, keywords: '관리자 분류 유형 admin categories' },
        { label: n ? `게시물 관리 (${n})` : '게시물 관리', hint: '관리자 · 비공개 글, 재검토 요청', path: '/admin/posts', icon: <IconShield />, keywords: '관리자 게시물 비공개 재검토 admin posts' },
        { label: '인기 트렌드 내보내기', hint: '관리자 · 기간별 순위 엑셀', path: '/admin/trends', icon: <IconShield />, keywords: '관리자 트렌드 엑셀 내보내기 admin trends' },
      );
    }
    return list;
  }, [s, admin]);

  const q = query.trim();
  const words = useMemo(() => terms(q), [q]);
  const shownCommands = useMemo(
    () => (words.length ? commands.filter((c) => words.every((w) => norm(`${c.label} ${c.hint} ${c.keywords}`).includes(w))) : commands),
    [commands, words],
  );
  const hits = useMemo(() => (q ? quickSearch(s, q, 5) : []), [s, q]);

  const items: Item[] = [
    ...shownCommands.map((cmd): Item => ({ type: 'cmd', cmd })),
    ...hits.map((hit): Item => ({ type: 'hit', hit })),
    ...(q ? [{ type: 'all' } as Item] : []),
  ];

  // 찾는 말이 바뀌면 맨 위를 고른다
  useEffect(() => setActive(0), [q]);

  // 고른 줄이 보이도록 굴린다
  useEffect(() => {
    listRef.current?.querySelector(`#palette-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function go(i: number) {
    const it = items[i];
    if (!it) return;
    navigated.current = true;
    close();
    navigate(it.type === 'cmd' ? it.cmd.path : it.type === 'hit' ? it.hit.path : searchPath(q));
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => stepIndex(a, e.key === 'ArrowDown' ? 1 : -1, items.length));
    } else if (e.key === 'Home' && e.ctrlKey) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End' && e.ctrlKey) {
      e.preventDefault();
      setActive(items.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(active);
    }
  }

  const option = (i: number, icon: ReactNode, title: string, sub?: string, extra = '') => (
    <li key={i} id={`palette-opt-${i}`} role="option" aria-selected={i === active} className={`palette-option${extra}`}
      onMouseMove={() => i !== active && setActive(i)} onClick={() => go(i)}>
      {icon}
      <span className="palette-text">
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
      </span>
    </li>
  );

  let i = 0;
  const cmdStart = i;
  i += shownCommands.length;
  const hitStart = i;
  i += hits.length;
  const allIndex = i;

  return (
    <dialog ref={ref} className="palette-dialog" data-hotkey-dialog aria-labelledby="palette-title"
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="palette-body">
        <h2 id="palette-title" className="sr-only">명령 팔레트</h2>
        <div className="palette-search">
          <span className="search-icon" aria-hidden="true"><IconSearch size={18} /></span>
          <input className="input" autoFocus value={query} maxLength={100} autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
            aria-activedescendant={items.length ? `palette-opt-${active}` : undefined}
            aria-label="이동할 화면이나 글 찾기" placeholder="화면 이름이나 글 제목을 입력하세요"
            onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} />
          <kbd className="palette-esc" aria-hidden="true">Esc</kbd>
        </div>
        <ul id="palette-list" ref={listRef} role="listbox" aria-label="명령과 검색 결과" className="palette-list">
          {shownCommands.length > 0 && (
            <li role="presentation">
              <div className="palette-group-title" id="palette-g-cmd" aria-hidden="true">이동</div>
              <ul role="group" aria-labelledby="palette-g-cmd">
                {shownCommands.map((c, k) => option(cmdStart + k, <span className="palette-icon" aria-hidden="true">{c.icon}</span>, c.label, c.hint))}
              </ul>
            </li>
          )}
          {q && (
            <li role="presentation">
              <div className="palette-group-title" id="palette-g-hit" aria-hidden="true">작업물·아이디어</div>
              <ul role="group" aria-labelledby="palette-g-hit">
                {hits.map((h, k) => option(hitStart + k, <HitIcon kind={h.kind} />, h.title, h.meta))}
                {option(allIndex, <span className="palette-icon" aria-hidden="true"><IconSearch size={16} /></span>,
                  `'${q}' 전체 결과 보기`, hits.length ? undefined : '맞는 글이 없어요', ' palette-all')}
              </ul>
            </li>
          )}
        </ul>
        <p className="palette-foot" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> 고르기</span>
          <span><kbd>Enter</kbd> 열기</span>
          <span><kbd>Esc</kbd> 닫기</span>
        </p>
        <span className="sr-only" aria-live="polite">{q ? `${items.length}개 항목` : ''}</span>
      </div>
    </dialog>
  );
}
