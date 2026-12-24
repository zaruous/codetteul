/**
 * 이주의 작업물(관리자 추천). 시안에서는 이 브라우저(localStorage)에 남긴다. 서버 연결 때 API 로 바꾼다.
 *
 * 규칙
 * - 관리자만 고르고 뺀다. 고른 관리자·시각·이유 한 줄(선택, 80자까지)을 남긴다.
 * - 주는 랭킹 주간과 같은 ISO 주(월요일 시작, 한국 날짜). 고른 그 주에만 보인다(다음 주가 되면 새로 고른다).
 * - 한 주에 최대 3개. 비공개(관리자 조치)된 작업물은 세지도, 보여 주지도 않는다.
 * - 외부 스킬 소개(origin = external)는 남이 만든 것이라 고를 수 없다(랭킹과 같은 기준).
 */
import { useSyncExternalStore } from 'react';
import { dayKey, periodStart, todayDate } from '../lib/period';
import { currentState, type State } from './store';
import type { FeaturedPick, Work } from './types';

export const FEATURED_MAX = 3;
export const FEATURED_NOTE_MAX = 80;
const KEY = 'codetteul.featured';

/** 이번 주(월요일) 키 */
export const weekKey = (d: Date = todayDate()) => dayKey(periodStart('week', d));

function load(): FeaturedPick[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as FeaturedPick[]) : [];
  } catch {
    return [];
  }
}

let picks: FeaturedPick[] = load();
const listeners = new Set<() => void>();

function set(next: FeaturedPick[]) {
  // 지난주 이전 기록은 지운다(이번 주 것만 쓰므로)
  const week = weekKey();
  picks = next.filter((p) => p.week >= week);
  try {
    localStorage.setItem(KEY, JSON.stringify(picks));
  } catch {
    /* 저장소를 못 쓰는 브라우저 */
  }
  listeners.forEach((l) => l());
}

export function useFeaturedPicks(): FeaturedPick[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => picks,
  );
}

/** 이번 주 이주의 작업물: 고른 순서대로, 지금 공개된 작업물만 */
export function featuredThisWeek(s: State, all: FeaturedPick[]): { pick: FeaturedPick; work: Work }[] {
  const week = weekKey();
  return all
    .filter((p) => p.week === week)
    .sort((a, b) => a.at.localeCompare(b.at))
    .flatMap((pick) => {
      const work = s.works.find((w) => w.id === pick.workId && !w.mod && w.origin !== 'external');
      return work ? [{ pick, work }] : [];
    })
    .slice(0, FEATURED_MAX);
}

/** 관리자: 이번 주 이주의 작업물로 고른다. 실패하면 이유를 돌려준다. */
export function featureWork(workId: number, note = ''): string | null {
  const s = currentState();
  if (!s.admin) return '관리자만 고를 수 있어요.';
  const work = s.works.find((w) => w.id === workId);
  if (!work) return '작업물을 찾을 수 없어요.';
  if (work.mod) return '비공개인 작업물은 고를 수 없어요.';
  if (work.origin === 'external') return '외부 스킬 소개는 고를 수 없어요.';
  const week = weekKey();
  if (picks.some((p) => p.week === week && p.workId === workId)) return '이미 이번 주 작업물로 골랐어요.';
  if (featuredThisWeek(s, picks).length >= FEATURED_MAX)
    return `이번 주에는 이미 ${FEATURED_MAX}개를 골랐어요. 하나를 뺀 뒤 골라 주세요.`;
  const text = note.trim();
  if (text.length > FEATURED_NOTE_MAX) return `고른 이유는 ${FEATURED_NOTE_MAX}자까지 적을 수 있어요.`;
  // 비공개라 세지 않는 예전 기록은 같은 작업물이면 지우고 새로 넣는다
  set([...picks.filter((p) => !(p.week === week && p.workId === workId)), { workId, week, by: s.me, at: new Date().toISOString(), note: text || undefined }]);
  return null;
}

/** 관리자: 이번 주 이주의 작업물에서 뺀다 */
export function unfeatureWork(workId: number): string | null {
  const s = currentState();
  if (!s.admin) return '관리자만 뺄 수 있어요.';
  const week = weekKey();
  if (!picks.some((p) => p.week === week && p.workId === workId)) return '이번 주 작업물이 아니에요.';
  set(picks.filter((p) => !(p.week === week && p.workId === workId)));
  return null;
}
