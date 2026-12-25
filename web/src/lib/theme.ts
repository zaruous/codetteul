import { useSyncExternalStore } from 'react';

/*
 * 화면 테마. <html data-theme="..."> 값 하나로 바꾼다.
 * - light: styles.css 의 기본 값(밝은 뜰). 덧입히는 규칙이 없다.
 * - 나머지: styles/theme-<이름>.css 가 :root 변수와 모양 규칙을 덮는다.
 * 첫 화면이 깜빡이지 않게 index.html 의 짧은 스크립트가 같은 저장 값을 먼저 읽어 속성을 붙인다.
 */
export type ThemeKey = 'dark' | 'editorial' | 'bento' | 'light';

export const THEMES: { key: ThemeKey; label: string; desc: string; swatch: [string, string]; bar: string }[] = [
  { key: 'dark', label: '다크 콘솔', desc: '어두운 바탕, 민트 강조', swatch: ['#141a22', '#3ee0a0'], bar: '#0d1218' },
  { key: 'editorial', label: '에디토리얼', desc: '종이 바탕, 큰 제목', swatch: ['#f4efe4', '#a63318'], bar: '#f4efe4' },
  { key: 'bento', label: '벤토', desc: '선명한 색 면, 둥근 칸', swatch: ['#4a32e6', '#c6f04f'], bar: '#f3f1ea' },
  { key: 'light', label: '밝은 뜰', desc: '흰 카드, 초록 강조', swatch: ['#ffffff', '#157a55'], bar: '#ffffff' },
];

export const DEFAULT_THEME: ThemeKey = 'dark';
const STORE_KEY = 'codetteul.theme';

const isTheme = (v: unknown): v is ThemeKey => THEMES.some((t) => t.key === v);

function read(): ThemeKey {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (isTheme(saved)) return saved;
  } catch {
    /* 저장소를 못 쓰는 환경: 기본 테마 */
  }
  return DEFAULT_THEME;
}

let current: ThemeKey = read();
const listeners = new Set<() => void>();

function apply(theme: ThemeKey) {
  document.documentElement.dataset.theme = theme;
  const bar = THEMES.find((t) => t.key === theme)?.bar;
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar);
}
apply(current);

export function getTheme(): ThemeKey {
  return current;
}

export function setTheme(theme: ThemeKey) {
  if (theme === current) return;
  current = theme;
  apply(theme);
  try {
    localStorage.setItem(STORE_KEY, theme);
  } catch {
    /* 저장하지 못해도 이번 화면에는 적용된다 */
  }
  listeners.forEach((l) => l());
}

/** 테마에 따라 마크업이나 색 표가 달라지는 곳에서 쓴다(트렌딩 1~3위 배치, 유형 얼굴 색). */
export function useTheme(): ThemeKey {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
