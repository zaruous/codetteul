import { useId, useRef, type KeyboardEvent } from 'react';

/**
 * WAI-ARIA 탭 패턴(키보드): 고른 탭만 Tab 키로 들어가고(roving tabindex),
 * ←/→ 로 앞뒤 탭(끝에서 처음으로 돈다), Home/End 로 처음/마지막 탭.
 *
 * - automatic(기본): 화살표로 옮기면 바로 그 탭을 고른다. 가벼운 탭에 쓴다.
 * - manual: 화살표는 포커스만 옮기고 Enter/Space(버튼 클릭)로 고른다.
 *   탭을 바꿀 때 확인 창이 뜨거나 무거운 일이 생기는 곳에 쓴다.
 *
 * 패널 id: `panel` 을 'single' 로 주면 탭들이 하나의 패널(고른 탭 내용만 그림)을 가리키고,
 * 'each'(기본)면 탭마다 자기 패널을 가리킨다.
 */
export interface UseTabsOptions<K extends string> {
  keys: readonly K[];
  selected: K;
  onSelect: (key: K) => void;
  activation?: 'automatic' | 'manual';
  panel?: 'each' | 'single';
  /** id 앞부분. 없으면 useId 로 만든다(페이지에 하나뿐이면 읽기 쉬운 이름을 줘도 된다) */
  idBase?: string;
}

export function useTabs<K extends string>({
  keys,
  selected,
  onSelect,
  activation = 'automatic',
  panel = 'each',
  idBase,
}: UseTabsOptions<K>) {
  const uid = useId();
  const base = idBase ?? `tabs${uid.replace(/:/g, '')}`;
  const refs = useRef(new Map<K, HTMLElement | null>());

  const tabId = (k: K) => `${base}-tab-${k}`;
  const panelId = (k: K) => (panel === 'single' ? `${base}-panel` : `${base}-panel-${k}`);

  const onKeyDown = (k: K) => (e: KeyboardEvent<HTMLElement>) => {
    const n = keys.length;
    const i = keys.indexOf(k);
    let next: number;
    if (e.key === 'ArrowRight') next = (i + 1) % n;
    else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;
    e.preventDefault();
    const nk = keys[next];
    refs.current.get(nk)?.focus();
    if (activation === 'automatic' && nk !== selected) onSelect(nk);
  };

  const tabProps = (k: K) => ({
    ref: (el: HTMLElement | null) => {
      refs.current.set(k, el);
    },
    role: 'tab' as const,
    id: tabId(k),
    'aria-selected': k === selected,
    'aria-controls': panelId(k),
    tabIndex: k === selected ? 0 : -1,
    onKeyDown: onKeyDown(k),
  });

  /** 패널 속성. 'single' 이면 인자 없이 고른 탭 기준으로 만든다 */
  const panelProps = (k: K = selected) => ({
    role: 'tabpanel' as const,
    id: panelId(k),
    'aria-labelledby': tabId(k),
  });

  return { tabProps, panelProps, tabId, panelId };
}
