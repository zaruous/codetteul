/**
 * 시안용 상태 저장소. 화면은 이 파일의 함수만 부르므로,
 * 서버 연결 단계에서 함수 내부를 API 호출로 바꾸면 된다.
 */
import { useSyncExternalStore } from 'react';
import { dayKey, todayDate } from '../lib/period';
import { seedData } from './mock';
import type { AiBadge, Comment, Division, Draft, Idea, IdeaKind, IdeaStatus, Origin, SkillInfo, User, Work, ZipInfo } from './types';

export interface State {
  users: User[];
  me: string;
  works: Work[];
  ideas: Idea[];
  comments: Comment[];
  /** `${workId}|${userId}` -> 점수 */
  myRatings: Record<string, number>;
  /** `${workId}|${userId}|${날짜}` : 사람당 하루 1회 조회 */
  viewed: Record<string, true>;
  drafts: Draft[];
  toast: { id: number; text: string } | null;
}

const draftKey = (id: string) => 'codetteul.drafts.' + id;

function loadDrafts(id: string): Draft[] {
  try {
    return JSON.parse(localStorage.getItem(draftKey(id)) ?? '[]') as Draft[];
  } catch {
    return [];
  }
}

function persistDrafts(drafts: Draft[]) {
  localStorage.setItem(draftKey(state.me), JSON.stringify(drafts));
}

let state: State = {
  ...seedData(),
  me: '',
  myRatings: {},
  viewed: {},
  drafts: [],
  toast: null,
};

const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getState = () => state;

function update(fn: (s: State) => State) {
  state = fn(state);
  listeners.forEach((l) => l());
}

export function useAppState() {
  return useSyncExternalStore(subscribe, getState);
}

/* ---------- 조회 도우미 ---------- */

export const userById = (s: State, id: string): User => s.users.find((u) => u.id === id) ?? { id, name: '알 수 없음', team: '' };

export const ideaStatus = (i: Idea): IdeaStatus => (i.workId ? 'done' : i.builders.length ? 'in_progress' : 'open');

export const empathyCount = (i: Idea) => i.seedEmpathy + i.empathizers.length;

export const commentsFor = (s: State, target: 'work' | 'idea', id: number) =>
  s.comments.filter((c) => c.target === target && c.targetId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export const myRating = (s: State, workId: number) => s.myRatings[`${workId}|${s.me}`];

/* ---------- 동작 ---------- */

let toastSeq = 0;
export function showToast(text: string) {
  const id = ++toastSeq;
  update((s) => ({ ...s, toast: { id, text } }));
  setTimeout(() => update((s) => (s.toast?.id === id ? { ...s, toast: null } : s)), 2600);
}

export function setIdentity(user: User | null) {
  const me = user?.id ?? '';
  const previous = userById(state, me);
  if (me === state.me && user && previous.name === user.name && previous.team === user.team) return;
  update((s) => ({
    ...s, me,
    users: user ? [...s.users.filter((u) => u.id !== me), { id: me, name: user.name, team: user.team }] : s.users,
    drafts: me === s.me ? s.drafts : me ? loadDrafts(me) : [],
    toast: null,
  }));
}

/** 사람당 하루 1회만 조회수를 올린다. 작성자 본인 조회는 세지 않는다. */
export function recordView(workId: number) {
  const s = state;
  const work = s.works.find((w) => w.id === workId);
  if (!work || work.authorId === s.me) return;
  const day = dayKey(todayDate());
  const key = `${workId}|${s.me}|${day}`;
  if (s.viewed[key]) return;
  update((st) => ({
    ...st,
    viewed: { ...st.viewed, [key]: true },
    works: st.works.map((w) =>
      w.id === workId
        ? { ...w, viewsTotal: w.viewsTotal + 1, viewsByDay: { ...w.viewsByDay, [day]: (w.viewsByDay[day] ?? 0) + 1 } }
        : w,
    ),
  }));
}

/** 별점: 1인 1회, 본인 작업물 금지. 실패하면 이유를 돌려준다. */
export function rateWork(workId: number, score: number): string | null {
  const s = state;
  const work = s.works.find((w) => w.id === workId);
  if (!work) return '작업물을 찾을 수 없어요.';
  if (work.authorId === s.me) return '본인 작업물은 평가할 수 없어요.';
  if (myRating(s, workId)) return '이미 평가했어요. 평가는 한 번만 할 수 있어요.';
  if (score < 1 || score > 5) return '별점은 1~5점이에요.';
  update((st) => ({
    ...st,
    myRatings: { ...st.myRatings, [`${workId}|${st.me}`]: score },
    works: st.works.map((w) => {
      if (w.id !== workId) return w;
      const day = dayKey(todayDate());
      const [c, sum] = w.ratingsByDay[day] ?? [0, 0];
      return {
        ...w,
        ratingSum: w.ratingSum + score,
        ratingCount: w.ratingCount + 1,
        ratingsByDay: { ...w.ratingsByDay, [day]: [c + 1, sum + score] as [number, number] },
      };
    }),
  }));
  return null;
}

let commentSeq = 1000;
export function addComment(target: 'work' | 'idea', targetId: number, body: string) {
  const c: Comment = { id: ++commentSeq, target, targetId, authorId: state.me, body, createdAt: new Date().toISOString() };
  update((s) => ({ ...s, comments: [...s.comments, c] }));
}

export function deleteComment(id: number) {
  update((s) => ({ ...s, comments: s.comments.filter((c) => !(c.id === id && c.authorId === s.me)) }));
}

export function toggleEmpathy(ideaId: number) {
  update((s) => ({
    ...s,
    ideas: s.ideas.map((i) =>
      i.id !== ideaId
        ? i
        : {
            ...i,
            empathizers: i.empathizers.includes(s.me) ? i.empathizers.filter((u) => u !== s.me) : [...i.empathizers, s.me],
          },
    ),
  }));
}

export function toggleBuild(ideaId: number) {
  update((s) => ({
    ...s,
    ideas: s.ideas.map((i) =>
      i.id !== ideaId || i.workId
        ? i
        : { ...i, builders: i.builders.includes(s.me) ? i.builders.filter((u) => u !== s.me) : [...i.builders, s.me] },
    ),
  }));
}

export function linkIdeaToWork(ideaId: number, workId: number) {
  update((s) => ({
    ...s,
    ideas: s.ideas.map((i) => (i.id === ideaId ? { ...i, workId, builders: i.builders.includes(s.me) ? i.builders : [...i.builders, s.me] } : i)),
    works: s.works.map((w) => (w.id === workId ? { ...w, ideaId } : w)),
  }));
}

export interface NewWork {
  title: string;
  bodyMd: string;
  division: Division;
  types: string[];
  primaryType: string;
  aiBadge: AiBadge;
  gitlabUrl?: string;
  zip?: ZipInfo;
  aiTools: string[];
  prompts: string;
  images: string[];
  ideaId?: number;
  origin?: Origin;
  skill?: SkillInfo;
}

export function createWork(input: NewWork): number {
  const id = Math.max(0, ...state.works.map((w) => w.id)) + 1;
  const work: Work = {
    ...input,
    types: [input.primaryType, ...input.types.filter((t) => t !== input.primaryType)],
    id,
    authorId: state.me,
    createdAt: new Date().toISOString(),
    viewsByDay: {},
    ratingsByDay: {},
    viewsTotal: 0,
    ratingSum: 0,
    ratingCount: 0,
  };
  update((s) => ({ ...s, works: [work, ...s.works] }));
  if (input.ideaId) linkIdeaToWork(input.ideaId, id);
  return id;
}

/** 작성자만: 새 버전을 게시한 뒤 설치 정보를 바꾼다. */
export function updateWorkSkill(workId: number, skill: SkillInfo, zip?: ZipInfo) {
  update((s) => ({
    ...s,
    works: s.works.map((w) => (w.id === workId && w.authorId === s.me ? { ...w, skill, zip: zip ?? w.zip } : w)),
  }));
}

export function createIdea(input: { kind: IdeaKind; title: string; bodyMd: string; division?: Division }): number {
  const id = Math.max(0, ...state.ideas.map((i) => i.id)) + 1;
  const idea: Idea = {
    ...input,
    id,
    authorId: state.me,
    createdAt: new Date().toISOString(),
    seedEmpathy: 0,
    empathizers: [],
    builders: [],
  };
  update((s) => ({ ...s, ideas: [idea, ...s.ideas] }));
  return id;
}

export function saveDraft(d: { id?: string; kind: 'work' | 'idea'; title: string; payload: unknown }): string {
  const id = d.id ?? `d${Date.now().toString(36)}`;
  const draft: Draft = { id, kind: d.kind, title: d.title, payload: d.payload, updatedAt: new Date().toISOString() };
  update((s) => {
    const drafts = [draft, ...s.drafts.filter((x) => x.id !== id)];
    persistDrafts(drafts);
    return { ...s, drafts };
  });
  return id;
}

export function deleteDraft(id: string) {
  update((s) => {
    const drafts = s.drafts.filter((x) => x.id !== id);
    persistDrafts(drafts);
    return { ...s, drafts };
  });
}
