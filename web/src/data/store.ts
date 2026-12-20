/**
 * 시안용 상태 저장소. 화면은 이 파일의 함수만 부르므로,
 * 서버 연결 단계에서 함수 내부를 API 호출로 바꾸면 된다.
 */
import { useSyncExternalStore } from 'react';
import { dayKey, todayDate } from '../lib/period';
import { seedData } from './mock';
import type { AiBadge, Comment, Division, Draft, Idea, IdeaKind, IdeaStatus, ModEvent, ModReason, Moderation, Notice, NoticeKind, Origin, RatingDist, SkillInfo, User, Work, ZipInfo } from './types';

export interface State {
  users: User[];
  me: string;
  /** 지금 사람이 관리자인지(로그인 계정의 admin) */
  admin: boolean;
  works: Work[];
  ideas: Idea[];
  comments: Comment[];
  /** `${workId}|${userId}` -> 점수 */
  myRatings: Record<string, number>;
  /** `${workId}|${userId}|${날짜}` : 사람당 하루 1회 조회 */
  viewed: Record<string, true>;
  drafts: Draft[];
  /** 모든 사람의 알림. 화면은 noticesFor 로 내 것만 본다 */
  notices: Notice[];
  /** 사람 id -> 대표로 고정한 작업물 id */
  pins: Record<string, number>;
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

/* ---------- 알림·대표 작업물: 시안에서는 내 것만 이 브라우저에 남긴다(서버 연결 때 API로) ---------- */

const noticeKey = (id: string) => 'codetteul.notices.' + id;
const pinKey = (id: string) => 'codetteul.pin.' + id;

function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function saveJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* 저장소를 못 쓰는 브라우저 */
  }
}

function persistMine(s: State) {
  if (!s.me) return;
  saveJson(noticeKey(s.me), s.notices.filter((n) => n.userId === s.me));
  if (s.pins[s.me]) saveJson(pinKey(s.me), s.pins[s.me]);
  else {
    try {
      localStorage.removeItem(pinKey(s.me));
    } catch {
      /* 저장소를 못 쓰는 브라우저 */
    }
  }
}

/** 시안용: 관리자 화면에서 볼 수 있게 비공개 글 몇 개를 만들어 둔다(서버 연결 때 지운다) */
function seedModeration(d: ReturnType<typeof seedData>) {
  const at = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const mod = (reason: ModReason, note: string, hiddenH: number, request?: { note: string; h: number }): { mod: Moderation; modLog: ModEvent[] } => {
    const log: ModEvent[] = [{ at: at(hiddenH), by: 'u7', action: 'hide', reason, note }];
    if (request) {
      log.push({ at: at(request.h + 1), by: '', action: 'edit' }, { at: at(request.h), by: '', action: 'request', note: request.note });
    }
    return {
      mod: {
        status: request ? 'review' : 'hidden',
        reason,
        note,
        hiddenAt: at(hiddenH),
        hiddenBy: 'u7',
        decidedAt: at(hiddenH),
        editedAt: request ? at(request.h + 1) : undefined,
        request: request ? { note: request.note, at: at(request.h) } : undefined,
      },
      modLog: log,
    };
  };
  const works = d.works.map((w) => {
    if (w.id === 13) {
      const m = mod('off_topic', '회고 게임 자체보다 사내 메신저 캡처가 대부분이라 작업물 소개로 보기 어려워요. 만든 과정과 결과를 적어 주세요.', 30, {
        note: '메신저 캡처를 빼고, 만든 과정과 팀 회고에서 써 본 결과를 본문에 적었어요.',
        h: 3,
      });
      m.modLog = m.modLog.map((e) => (e.by ? e : { ...e, by: w.authorId }));
      return { ...w, ...m };
    }
    if (w.id === 12) return { ...w, ...mod('sensitive', '본문 예시 SQL 에 실제 고객 테이블 이름과 계정 일부가 보여요. 가린 뒤 다시 요청해 주세요.', 50) };
    return w;
  });
  const ideas = d.ideas.map((i) => (i.id === 6 ? { ...i, ...mod('abuse', '특정 팀을 지목해 낮춰 부르는 표현이 있어요. 표현을 고쳐 주세요.', 20) } : i));
  return { ...d, works, ideas };
}

let state: State = {
  ...seedModeration(seedData()),
  me: '',
  admin: false,
  myRatings: {},
  viewed: {},
  drafts: [],
  notices: [],
  // 시안용: 김하늘 님은 대표 작업물을 골라 둔 상태
  pins: { u1: 2 },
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

/** 다른 data 모듈(ideaExtras 등)이 상태를 바꿀 때 쓴다 */
export const patchState = (fn: (s: State) => State) => update(fn);
export const currentState = () => state;

export function useAppState() {
  return useSyncExternalStore(subscribe, getState);
}

/* ---------- 조회 도우미 ---------- */

export const userById = (s: State, id: string): User => s.users.find((u) => u.id === id) ?? { id, name: '알 수 없음', team: '' };

export const ideaStatus = (i: Idea): IdeaStatus => (i.workId ? 'done' : i.builders.length ? 'in_progress' : 'open');

/** 상태가 마지막으로 바뀐 시각. 기록이 없으면 올린 시각. */
export const ideaStatusChangedAt = (i: Idea): string => i.statusChangedAt ?? i.createdAt;

/** 바뀐 뒤 상태가 달라졌으면 statusChangedAt 을 지금으로 찍는다. */
const stampStatus = (prev: Idea, next: Idea): Idea =>
  ideaStatus(prev) === ideaStatus(next) ? next : { ...next, statusChangedAt: new Date().toISOString() };

export const empathyCount = (i: Idea) => i.seedEmpathy + i.empathizers.length;

export const commentsFor = (s: State, target: 'work' | 'idea', id: number) =>
  s.comments.filter((c) => c.target === target && c.targetId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export const myRating = (s: State, workId: number) => s.myRatings[`${workId}|${s.me}`];

/** 내 알림, 최근 순 */
export const noticesFor = (s: State) => s.notices.filter((n) => n.userId === s.me).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const unreadCount = (s: State) => s.notices.filter((n) => n.userId === s.me && !n.read).length;

/* ---------- 비공개 글 ---------- */

type Post = { authorId: string; mod?: Moderation };

/** 비공개 글은 작성자와 관리자만 본다 */
export const canSee = (s: State, p: Post) => !p.mod || p.authorId === s.me || s.admin;
/** 목록·랭킹·검색에 쓰는 공개 글 */
export const publicWorks = (s: State) => s.works.filter((w) => !w.mod);
/** 다른 아이디어로 합쳐진 글(merge)도 목록·보드·검색에서 뺀다. 주소로는 열린다 */
export const publicIdeas = (s: State) => s.ideas.filter((i) => !i.mod && !i.merge);
/** 관리자가 볼 재검토 요청 수 */
export const reviewCount = (s: State) => [...s.works, ...s.ideas].filter((p) => p.mod?.status === 'review').length;
/** 작성자가 결정 뒤에 고쳤는지(재검토 요청 조건) */
export const editedSinceDecision = (m: Moderation) => !!m.editedAt && m.editedAt > m.decidedAt;

/** 행동한 사람(actor)을 빼고, 같은 사람에게 두 번 보내지 않는다 */
export function makeNotices(recipients: string[], n: { kind: NoticeKind; actorId: string; target: 'work' | 'idea'; targetId: number; workId?: number; ideaId?: number }): Notice[] {
  const at = new Date().toISOString();
  return [...new Set(recipients)]
    .filter((u) => u && u !== n.actorId)
    .map((userId) => ({ ...n, id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, userId, createdAt: at, read: false }));
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

/**
 * 시안용 예시 알림: 처음 들어온 사람에게 진행 중·완성 아이디어 하나씩 공감해 둔 것으로 보고 알림 두 개를 만든다.
 * 서버 연결 뒤에는 지운다.
 */
function seedNotices(me: string, s: State): { notices: Notice[]; ideas: Idea[] } {
  const building = s.ideas.find((i) => !i.workId && i.builders.length && i.authorId !== me);
  const done = s.ideas.find((i) => i.workId && i.authorId !== me);
  const notices: Notice[] = [];
  if (building)
    notices.push({ id: 'seed-build', userId: me, kind: 'idea_build', actorId: building.builders[0], target: 'idea', targetId: building.id, createdAt: minutesAgo(35), read: false });
  if (done) {
    const w = s.works.find((x) => x.id === done.workId);
    notices.push({ id: 'seed-done', userId: me, kind: 'idea_done', actorId: w?.authorId ?? done.authorId, target: 'idea', targetId: done.id, workId: done.workId, createdAt: minutesAgo(60 * 26), read: true });
  }
  return { notices, ideas: seedLikes(me, s.ideas, notices) };
}

/** 예시 알림이 가리키는 아이디어에 공감해 둔 것으로 맞춘다(시안 데이터는 새로 고침마다 처음으로 돌아가므로 매번) */
function seedLikes(me: string, ideas: Idea[], notices: Notice[]): Idea[] {
  const liked = new Set(notices.filter((n) => n.userId === me && n.id.startsWith('seed-')).map((n) => n.targetId));
  return ideas.map((i) => (liked.has(i.id) && !i.empathizers.includes(me) ? { ...i, empathizers: [...i.empathizers, me] } : i));
}

/* ---------- 동작 ---------- */

let toastSeq = 0;
export function showToast(text: string) {
  const id = ++toastSeq;
  update((s) => ({ ...s, toast: { id, text } }));
  setTimeout(() => update((s) => (s.toast?.id === id ? { ...s, toast: null } : s)), 2600);
}

export function setIdentity(user: (User & { admin?: boolean }) | null) {
  const me = user?.id ?? '';
  const admin = !!user?.admin;
  const previous = userById(state, me);
  if (me === state.me && admin === state.admin && user && previous.name === user.name && previous.team === user.team) return;
  update((s) => {
    const next: State = {
      ...s, me, admin,
      users: user ? [...s.users.filter((u) => u.id !== me), { id: me, name: user.name, team: user.team }] : s.users,
      drafts: me === s.me ? s.drafts : me ? loadDrafts(me) : [],
      toast: null,
    };
    if (!me || me === s.me) return next;
    const others = s.notices.filter((n) => n.userId !== me);
    const saved = loadJson<Notice[]>(noticeKey(me));
    const pin = loadJson<number>(pinKey(me));
    const pins = { ...s.pins };
    if (pin) pins[me] = pin;
    if (saved) return { ...next, ideas: seedLikes(me, next.ideas, saved), notices: [...others, ...saved], pins };
    const seed = seedNotices(me, next);
    const out = { ...next, ideas: seed.ideas, notices: [...others, ...seed.notices], pins };
    persistMine(out);
    return out;
  });
}

export function markNoticeRead(id: string) {
  update((s) => {
    const next = { ...s, notices: s.notices.map((n) => (n.id === id && n.userId === s.me ? { ...n, read: true } : n)) };
    persistMine(next);
    return next;
  });
}

export function markAllNoticesRead() {
  update((s) => {
    const next = { ...s, notices: s.notices.map((n) => (n.userId === s.me ? { ...n, read: true } : n)) };
    persistMine(next);
    return next;
  });
}

/** 내 작업물 하나를 대표로 고정한다. null 이면 풀기. */
export function pinWork(workId: number | null) {
  update((s) => {
    const pins = { ...s.pins };
    if (workId && s.works.some((w) => w.id === workId && w.authorId === s.me)) pins[s.me] = workId;
    else delete pins[s.me];
    const next = { ...s, pins };
    persistMine(next);
    return next;
  });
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
  if (!Number.isInteger(score) || score < 1 || score > 5) return '별점은 1~5점이에요.';
  update((st) => ({
    ...st,
    myRatings: { ...st.myRatings, [`${workId}|${st.me}`]: score },
    works: st.works.map((w) => {
      if (w.id !== workId) return w;
      const day = dayKey(todayDate());
      const [c, sum] = w.ratingsByDay[day] ?? [0, 0];
      const dist = [...(w.ratingDist ?? [0, 0, 0, 0, 0])] as RatingDist;
      dist[score - 1] += 1;
      return {
        ...w,
        ratingSum: w.ratingSum + score,
        ratingCount: w.ratingCount + 1,
        ratingDist: dist,
        ratingsByDay: { ...w.ratingsByDay, [day]: [c + 1, sum + score] as [number, number] },
      };
    }),
  }));
  return null;
}

let commentSeq = 1000;
export function addComment(target: 'work' | 'idea', targetId: number, body: string) {
  const c: Comment = { id: ++commentSeq, target, targetId, authorId: state.me, body, createdAt: new Date().toISOString() };
  const owner = target === 'work' ? state.works.find((w) => w.id === targetId)?.authorId : state.ideas.find((i) => i.id === targetId)?.authorId;
  const notices = makeNotices(owner ? [owner] : [], { kind: 'comment', actorId: state.me, target, targetId });
  update((s) => ({ ...s, comments: [...s.comments, c], notices: [...s.notices, ...notices] }));
}

export function deleteComment(id: number) {
  update((s) => ({ ...s, comments: s.comments.filter((c) => !(c.id === id && c.authorId === s.me)) }));
}

export function toggleEmpathy(ideaId: number) {
  update((s) => ({
    ...s,
    ideas: s.ideas.map((i) =>
      i.id !== ideaId || i.merge // 합쳐진 글은 남는 글에서 공감한다
        ? i
        : {
            ...i,
            empathizers: i.empathizers.includes(s.me) ? i.empathizers.filter((u) => u !== s.me) : [...i.empathizers, s.me],
          },
    ),
  }));
}

export function toggleBuild(ideaId: number) {
  const idea = state.ideas.find((i) => i.id === ideaId);
  // 새로 "만들어볼게요"를 누를 때만 알린다(취소는 알리지 않는다)
  const starting = idea && !idea.workId && !idea.merge && !idea.builders.includes(state.me);
  const notices = starting ? makeNotices([idea.authorId, ...idea.empathizers], { kind: 'idea_build', actorId: state.me, target: 'idea', targetId: ideaId }) : [];
  update((s) => ({
    ...s,
    notices: [...s.notices, ...notices],
    ideas: s.ideas.map((i) =>
      i.id !== ideaId || i.workId || i.merge
        ? i
        : stampStatus(i, { ...i, builders: i.builders.includes(s.me) ? i.builders.filter((u) => u !== s.me) : [...i.builders, s.me] }),
    ),
  }));
}

export function linkIdeaToWork(ideaId: number, workId: number) {
  const idea = state.ideas.find((i) => i.id === ideaId);
  const notices =
    idea && !idea.workId
      ? makeNotices([idea.authorId, ...idea.empathizers, ...idea.builders], { kind: 'idea_done', actorId: state.me, target: 'idea', targetId: ideaId, workId })
      : [];
  update((s) => ({
    ...s,
    notices: [...s.notices, ...notices],
    ideas: s.ideas.map((i) => (i.id === ideaId ? stampStatus(i, { ...i, workId, builders: i.builders.includes(s.me) ? i.builders : [...i.builders, s.me] }) : i)),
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

/* ---------- 비공개 조치와 재검토 ---------- */

export type PostKind = 'work' | 'idea';

const findPost = (s: State, kind: PostKind, id: number): (Work | Idea) | undefined =>
  kind === 'work' ? s.works.find((w) => w.id === id) : s.ideas.find((i) => i.id === id);

function patchPost(kind: PostKind, id: number, fn: <P extends Work | Idea>(p: P) => P, notices: Notice[] = []) {
  update((s) => ({
    ...s,
    works: kind === 'work' ? s.works.map((w) => (w.id === id ? fn(w) : w)) : s.works,
    ideas: kind === 'idea' ? s.ideas.map((i) => (i.id === id ? fn(i) : i)) : s.ideas,
    notices: [...s.notices, ...notices],
  }));
}

const now = () => new Date().toISOString();
const log = (p: Work | Idea, e: ModEvent) => [...(p.modLog ?? []), e];

/** 관리자: 공개 글을 비공개로 바꾼다. 실패하면 이유를 돌려준다. */
export function hidePost(kind: PostKind, id: number, reason: ModReason, note: string): string | null {
  const s = state;
  const p = findPost(s, kind, id);
  if (!s.admin) return '관리자만 비공개로 바꿀 수 있어요.';
  if (!p) return '글을 찾을 수 없어요.';
  if (p.mod) return '이미 비공개인 글이에요.';
  if (note.trim().length < 5) return '작성자가 고칠 수 있게 사유를 5자 이상 적어 주세요.';
  const at = now();
  const mod: Moderation = { status: 'hidden', reason, note: note.trim(), hiddenAt: at, hiddenBy: s.me, decidedAt: at };
  patchPost(kind, id, (x) => ({ ...x, mod, modLog: log(x, { at, by: s.me, action: 'hide', reason, note: note.trim() }) }),
    makeNotices([p.authorId], { kind: 'mod_hidden', actorId: s.me, target: kind, targetId: id }));
  return null;
}

/** 관리자: 다시 공개한다(재검토 요청이 없어도 된다) */
export function restorePost(kind: PostKind, id: number, note = ''): string | null {
  const s = state;
  const p = findPost(s, kind, id);
  if (!s.admin) return '관리자만 다시 공개할 수 있어요.';
  if (!p?.mod) return '비공개인 글이 아니에요.';
  patchPost(kind, id, (x) => ({ ...x, mod: undefined, modLog: log(x, { at: now(), by: s.me, action: 'restore', note: note.trim() || undefined }) }),
    makeNotices([p.authorId], { kind: 'mod_restored', actorId: s.me, target: kind, targetId: id }));
  return null;
}

/** 관리자: 재검토 뒤 비공개를 유지한다. 작성자는 다시 고쳐야 요청할 수 있다. */
export function keepHidden(kind: PostKind, id: number, reply: string): string | null {
  const s = state;
  const p = findPost(s, kind, id);
  if (!s.admin) return '관리자만 처리할 수 있어요.';
  if (!p?.mod) return '비공개인 글이 아니에요.';
  if (reply.trim().length < 5) return '무엇을 더 고쳐야 하는지 5자 이상 적어 주세요.';
  const at = now();
  patchPost(kind, id, (x) => ({
    ...x,
    mod: { ...x.mod!, status: 'hidden', reply: reply.trim(), decidedAt: at, editedAt: undefined, request: undefined },
    modLog: log(x, { at, by: s.me, action: 'keep', note: reply.trim() }),
  }), makeNotices([p.authorId], { kind: 'mod_kept', actorId: s.me, target: kind, targetId: id }));
  return null;
}

export interface PostEdit {
  title: string;
  bodyMd: string;
  /** 작업물만 */
  prompts?: string;
  gitlabUrl?: string;
  images?: string[];
}

/** 작성자: 비공개된 글을 고친다(재검토를 기다리는 동안은 고칠 수 없다) */
export function editHiddenPost(kind: PostKind, id: number, e: PostEdit): string | null {
  const s = state;
  const p = findPost(s, kind, id);
  if (!p) return '글을 찾을 수 없어요.';
  if (p.authorId !== s.me) return '작성자만 고칠 수 있어요.';
  if (!p.mod) return '비공개된 글만 고칠 수 있어요.';
  if (p.mod.status === 'review') return '재검토를 기다리는 동안은 고칠 수 없어요.';
  const at = now();
  patchPost(kind, id, (x) => ({
    ...x,
    title: e.title.trim(),
    bodyMd: e.bodyMd,
    ...(kind === 'work' ? { prompts: e.prompts ?? '', gitlabUrl: e.gitlabUrl?.trim() || undefined, images: e.images ?? [] } : {}),
    updatedAt: at,
    mod: { ...x.mod!, editedAt: at },
    modLog: log(x, { at, by: s.me, action: 'edit' }),
  }));
  return null;
}

/** 작성자: 고친 뒤 재검토를 요청한다 */
export function requestReview(kind: PostKind, id: number, note: string): string | null {
  const s = state;
  const p = findPost(s, kind, id);
  if (!p) return '글을 찾을 수 없어요.';
  if (p.authorId !== s.me) return '작성자만 요청할 수 있어요.';
  if (!p.mod) return '비공개된 글이 아니에요.';
  if (p.mod.status === 'review') return '이미 재검토를 요청했어요.';
  if (!editedSinceDecision(p.mod)) return '먼저 사유에 맞게 글을 고쳐 주세요.';
  if (note.trim().length < 5) return '무엇을 고쳤는지 5자 이상 적어 주세요.';
  const at = now();
  patchPost(kind, id, (x) => ({
    ...x,
    mod: { ...x.mod!, status: 'review', request: { note: note.trim(), at } },
    modLog: log(x, { at, by: s.me, action: 'request', note: note.trim() }),
  }));
  return null;
}
