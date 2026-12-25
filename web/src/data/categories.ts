import { useSyncExternalStore } from 'react';
import { api } from '../lib/api';
import type { ThemeKey } from '../lib/theme';
import type { AiBadge, Division, IdeaKind, TypeDef } from './types';

export const DIVISIONS: Record<Division, string> = {
  work: '업무용',
  nonwork: '비업무용',
};

/*
 * 분류(유형)는 서버의 types 표에서 받는다. 기본 분류는 server/db/duckdb/0005_categories_dml.sql.
 * 관리자가 바꾸면 setTypes 로 바로 반영되고, useTypes 를 쓰는 화면이 다시 그려진다.
 */
let types: TypeDef[] = [];
const listeners = new Set<() => void>();

export function setTypes(list: TypeDef[]) {
  types = list;
  listeners.forEach((l) => l());
}

export async function loadTypes() {
  setTypes(await api<TypeDef[]>('/categories'));
}

export function useTypes() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => types,
  );
}

export const MAX_TYPES = 3;

export const typeName = (code: string) => types.find((t) => t.code === code)?.name ?? code;
export const typeDef = (code: string) => types.find((t) => t.code === code);
/** 메뉴·올리기·랭킹 범위에 쓰는 목록. 숨긴 분류는 withHidden 일 때만 포함. */
export const typesOf = (d: Division, withHidden = false) =>
  types.filter((t) => t.division === d && (withHidden || t.active));

export const AI_BADGES: Record<AiBadge, { label: string; desc: string }> = {
  ai_generated: { label: 'AI 생성', desc: '대부분을 AI가 만들고 사람이 검토했어요' },
  ai_assisted: { label: 'AI 보조', desc: '사람이 주도하고 AI가 일부를 도왔어요' },
  handmade: { label: '직접 제작', desc: 'AI 없이 직접 만들었어요' },
};

export const IDEA_KINDS: Record<IdeaKind, { label: string; desc: string }> = {
  propose: { label: '제안해요', desc: '내 아이디어를 나눠요. 공감을 받고 만들 사람이 나서요.' },
  request: { label: '찾아요', desc: '이런 기능을 구현해 주세요. 필요한 것을 적으면 만들어 줄 사람이나 방법을 구해요.' },
};
export const IDEA_KIND_ORDER: IdeaKind[] = ['propose', 'request'];

export const AI_BADGE_ORDER: AiBadge[] = ['ai_generated', 'ai_assisted', 'handmade'];

export const AI_TOOLS = ['Claude', 'ChatGPT', 'GitHub Copilot', 'Cursor', 'Gemini'];

/*
 * 작업물 얼굴(캡처가 없을 때의 대체 썸네일) 색과 아이콘.
 * 테마마다 12색 표가 따로 있다. 값은 [면 시작, 면 끝, 선 아이콘] 이고, 아이콘은 두 면 색 모두와 대비 3:1 이상이다(WCAG 1.4.11).
 * 기본 분류는 아래 표로 고정하고, 관리자가 새로 만든 분류는 코드 해시로 팔레트에서 고른다.
 */
export type TypeIconKey =
  | 'bolt' | 'box' | 'layers' | 'server' | 'chart' | 'book' | 'terminal'
  | 'rocket' | 'gauge' | 'cap' | 'flask' | 'gamepad' | 'code';

type Face = readonly [from: string, to: string, ink: string];
const WHITE = '#ffffff';
const PAPER = '#fffdf8';

/** 밝은 뜰: 선명한 두 색 그러데이션 + 흰 아이콘 */
const LIGHT_FACES: readonly Face[] = [
  ['#157a55', '#2f9e6e', WHITE], // 0 초록(브랜드)
  ['#0f766e', '#0e9384', WHITE], // 1 청록
  ['#2556c4', '#4f86f7', WHITE], // 2 파랑
  ['#4338ca', '#6d70f0', WHITE], // 3 남색
  ['#6d28d9', '#9b5de5', WHITE], // 4 보라
  ['#b0306a', '#e0577f', WHITE], // 5 분홍
  ['#c2410c', '#dd6b2a', WHITE], // 6 주황
  ['#8f5207', '#c27a12', WHITE], // 7 호박
  ['#334155', '#5b6b82', WHITE], // 8 회청
  ['#0e7490', '#1b9bc0', WHITE], // 9 하늘
  ['#3f6212', '#5f8a14', WHITE], // 10 올리브
  ['#9f1239', '#d43d5c', WHITE], // 11 진홍
];

/** 다크 콘솔: 짙은 면은 튀지 않게 두고 색은 선 아이콘이 낸다(아이콘 대비 5.9:1 이상) */
const DARK_FACES: readonly Face[] = [
  ['#0f2a20', '#17402f', '#4fe3a6'], // 0 초록(브랜드)
  ['#0c2a2a', '#124040', '#45d6cf'], // 1 청록
  ['#101f3d', '#182f5c', '#7fb0ff'], // 2 파랑
  ['#1a1a45', '#272766', '#a3a6ff'], // 3 남색
  ['#24173f', '#36225e', '#c29bff'], // 4 보라
  ['#351529', '#4f1f3d', '#ff8fc0'], // 5 분홍
  ['#36190c', '#502510', '#ff9a5c'], // 6 주황
  ['#2e210a', '#45310d', '#f0b64a'], // 7 호박
  ['#1b232e', '#283443', '#a9b8cb'], // 8 회청
  ['#0b2633', '#103a4d', '#5cc8ee'], // 9 하늘
  ['#1e290c', '#2e3e10', '#b4d455'], // 10 올리브
  ['#360f1a', '#521626', '#ff8494'], // 11 진홍
];

/** 에디토리얼: 인쇄 잉크처럼 가라앉은 색 + 종이색 아이콘(대비 4.5:1 이상) */
const EDITORIAL_FACES: readonly Face[] = [
  ['#1f4d3a', '#2c6a50', PAPER], // 0 숲
  ['#1e4e52', '#2d6b70', PAPER], // 1 청록
  ['#27406b', '#3a5a8c', PAPER], // 2 잉크 파랑
  ['#3a3566', '#544e8a', PAPER], // 3 남색
  ['#55305f', '#744682', PAPER], // 4 자두
  ['#7a2f4a', '#9a4763', PAPER], // 5 포도주
  ['#8f3a1a', '#a84e28', PAPER], // 6 녹
  ['#6b4a0c', '#83601a', PAPER], // 7 황토
  ['#33383f', '#4f5660', PAPER], // 8 흑연
  ['#24566e', '#316a85', PAPER], // 9 강철
  ['#4a5420', '#5d682c', PAPER], // 10 올리브
  ['#7d1f2b', '#a03542', PAPER], // 11 적갈
];

/** 벤토: 밝은 뜰 표에서 브랜드색을 남보라로, 남색·회청을 먹색 계열로 바꿨다 */
const BENTO_FACES: readonly Face[] = LIGHT_FACES.map((f, i) =>
  i === 0 ? ['#4a32e6', '#6a55f0', WHITE] : i === 3 ? ['#2b2f4a', '#4a4f73', WHITE] : i === 8 ? ['#3d4a63', '#5b6b82', WHITE] : f,
);

export const FACE_PALETTES: Record<ThemeKey, readonly Face[]> = {
  light: LIGHT_FACES,
  dark: DARK_FACES,
  editorial: EDITORIAL_FACES,
  bento: BENTO_FACES,
};

const BUILTIN_FACES: Record<string, { palette: number; icon: TypeIconKey }> = {
  automation: { palette: 7, icon: 'bolt' },
  module: { palette: 3, icon: 'box' },
  library: { palette: 1, icon: 'layers' },
  infra: { palette: 8, icon: 'server' },
  'data-ai': { palette: 2, icon: 'chart' },
  docs: { palette: 9, icon: 'book' },
  'work-skill': { palette: 0, icon: 'terminal' },
  side: { palette: 6, icon: 'rocket' },
  productivity: { palette: 10, icon: 'gauge' },
  study: { palette: 4, icon: 'cap' },
  'ai-lab': { palette: 5, icon: 'flask' },
  fun: { palette: 11, icon: 'gamepad' },
  'nonwork-skill': { palette: 0, icon: 'terminal' },
};

/** FNV-1a 32비트. 같은 코드는 언제나 같은 값. */
function hashCode(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface TypeFace {
  from: string;
  to: string;
  /** 선 아이콘 색 */
  ink: string;
  icon: TypeIconKey;
}

/** 대표 유형 코드 → 얼굴 색·아이콘. 모르는 코드도 해시로 늘 같은 색을 준다. */
export function typeFace(code: string, theme: ThemeKey): TypeFace {
  const b = BUILTIN_FACES[code];
  const palette = FACE_PALETTES[theme];
  const [from, to, ink] = palette[b ? b.palette : hashCode(code) % palette.length];
  const icon: TypeIconKey = b ? b.icon : /skill$/.test(code) ? 'terminal' : 'code';
  return { from, to, ink, icon };
}
