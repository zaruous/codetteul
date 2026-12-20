/*
 * 상단 검색창 + 입력 중 미리보기(상위 5개).
 * WAI-ARIA 콤보박스 패턴: 입력 칸이 combobox, 아래 목록이 listbox.
 * ↑↓ 로 고르고 Enter 로 열기, Esc 로 닫기. 고른 것이 없을 때 Enter 는 검색 화면으로 간다.
 */
import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../data/store';
import { MAX_QUERY, quickSearch, searchPath } from '../lib/search';
import { stepIndex } from '../lib/hotkeys';
import { IconSearch } from './Icons';
import { HitIcon } from './CommandPalette';
import '../styles/palette.css';

const LIST_ID = 'header-q-list';
const optId = (i: number) => `header-q-opt-${i}`;

interface Props {
  query: string;
  setQuery: (q: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

export function SearchSuggest({ query, setQuery, inputRef }: Props) {
  const s = useAppState();
  const navigate = useNavigate();
  const [debounced, setDebounced] = useState(query);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 150);
    return () => window.clearTimeout(t);
  }, [query]);

  const q = debounced.trim();
  const hits = useMemo(() => (q ? quickSearch(s, q, 5) : []), [s, q]);
  // 마지막 칸은 늘 "전체 결과 보기"
  const count = q ? hits.length + 1 : 0;
  const expanded = open && count > 0;

  // 목록이 바뀌면 고른 위치를 지운다
  useEffect(() => setActive(-1), [q]);

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function choose(i: number) {
    close();
    if (i < hits.length) {
      setQuery('');
      inputRef.current?.blur();
      navigate(hits[i].path);
    } else {
      navigate(searchPath(query));
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    close();
    navigate(searchPath(query));
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!q) return;
        e.preventDefault();
        if (!open) {
          setOpen(true);
          setActive(e.key === 'ArrowDown' ? 0 : count - 1);
        } else {
          setActive((a) => stepIndex(a, e.key === 'ArrowDown' ? 1 : -1, count));
        }
        break;
      }
      case 'Enter':
        if (expanded && active >= 0) {
          e.preventDefault();
          choose(active);
        }
        break;
      case 'Escape':
        // 목록이 열려 있으면 목록만 닫는다(검색어는 그대로). 닫혀 있으면 기본 동작(검색어 지우기).
        if (expanded) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        break;
    }
  }

  const activeId = expanded && active >= 0 ? optId(active) : undefined;

  return (
    <form className="header-search" role="search" onSubmit={submit}>
      <label htmlFor="header-q" className="sr-only">작업물·아이디어 검색</label>
      <span className="search-icon" aria-hidden="true"><IconSearch size={18} /></span>
      <input id="header-q" ref={inputRef} type="search" className="input" maxLength={MAX_QUERY} value={query}
        role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={LIST_ID}
        aria-activedescendant={activeId} autoComplete="off"
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onKeyDown={onKeyDown}
        placeholder="작업물·아이디어 검색" aria-keyshortcuts="/" enterKeyHint="search" />
      <kbd className="search-key" aria-hidden="true">/</kbd>
      <ul id={LIST_ID} role="listbox" aria-label="검색 미리보기" className="suggest-list" hidden={!expanded}>
        {expanded && hits.map((h, i) => (
          <li key={`${h.kind}-${h.id}`} id={optId(i)} role="option" aria-selected={i === active}
            className="palette-option" onMouseDown={(e) => e.preventDefault()} onMouseMove={() => setActive(i)} onClick={() => choose(i)}>
            <HitIcon kind={h.kind} />
            <span className="palette-text">
              <strong>{h.title}</strong>
              <small>{h.meta}</small>
            </span>
          </li>
        ))}
        {expanded && (
          <li id={optId(hits.length)} role="option" aria-selected={active === hits.length}
            className="palette-option palette-all" onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => setActive(hits.length)} onClick={() => choose(hits.length)}>
            <span className="palette-icon" aria-hidden="true"><IconSearch size={16} /></span>
            <span className="palette-text">
              <strong>'{q}' 전체 결과 보기</strong>
              {!hits.length && <small>미리보기에 맞는 글이 없어요</small>}
            </span>
          </li>
        )}
      </ul>
      <span className="sr-only" aria-live="polite">
        {expanded ? (hits.length ? `미리보기 ${hits.length}개. 위아래 화살표로 고르세요.` : '맞는 글이 없어요.') : ''}
      </span>
    </form>
  );
}
