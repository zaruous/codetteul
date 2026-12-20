import { useSyncExternalStore } from 'react';
import { api } from '../lib/api';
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
