/*
 * 작업물·아이디어 검색 (지금은 브라우저 안의 시안 데이터를 찾는다).
 * 서버로 옮길 때는 이 파일의 규칙을 그대로 SQL 로 옮기면 된다.
 *
 * - 띄어쓰기로 나눈 단어가 모두 들어 있어야 한다(AND). 대소문자는 구분하지 않는다.
 * - 점수: 제목 3, 유형·태그·작성자 2, 본문·프롬프트 1 을 단어마다 더한다.
 * - 정렬: 점수 높은 순 → 최신순
 */
import { AI_BADGE_ORDER, AI_BADGES, DIVISIONS, IDEA_KINDS, typeName } from '../data/categories';
import { publicIdeas, publicWorks, type State, userById } from '../data/store';
import type { AiBadge, Division, Idea, Work } from '../data/types';
import { isSkillType } from './skill';

export const MAX_QUERY = 100;

const norm = (s: string) => s.normalize('NFC').toLowerCase();

export function terms(q: string): string[] {
  return [...new Set(norm(q.slice(0, MAX_QUERY)).split(/\s+/).filter(Boolean))];
}

type Fields = [title: string, tags: string, body: string];

function score([title, tags, body]: Fields, words: string[]): number {
  const t = norm(title), g = norm(tags), b = norm(body);
  let total = 0;
  for (const w of words) {
    const s = (t.includes(w) ? 3 : 0) + (g.includes(w) ? 2 : 0) + (b.includes(w) ? 1 : 0);
    if (!s) return 0;
    total += s;
  }
  return total;
}

function rank<T extends { createdAt: string }>(items: T[], fields: (x: T) => Fields, words: string[]): T[] {
  if (!words.length) return [];
  return items
    .map((x) => ({ x, s: score(fields(x), words) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || b.x.createdAt.localeCompare(a.x.createdAt))
    .map((r) => r.x);
}

function author(s: State, id: string) {
  const u = userById(s, id);
  return `${u.name} ${u.team}`;
}

function workFields(s: State, w: Work): Fields {
  return [
    w.title,
    [
      ...w.types.map(typeName),
      DIVISIONS[w.division],
      w.origin === 'external' ? '외부 스킬' : AI_BADGES[w.aiBadge].label,
      ...w.aiTools,
      author(s, w.authorId),
      w.skill?.plugin ?? '',
      w.skill?.author ?? '',
    ].join(' '),
    `${w.bodyMd} ${w.prompts} ${w.skill?.usage ?? ''}`,
  ];
}

function ideaFields(s: State, i: Idea): Fields {
  return [
    i.title,
    [IDEA_KINDS[i.kind].label, i.division ? DIVISIONS[i.division] : '', author(s, i.authorId)].join(' '),
    i.bodyMd,
  ];
}

export function searchWorks(s: State, words: string[]): Work[] {
  return rank(publicWorks(s), (w) => workFields(s, w), words);
}

export function searchIdeas(s: State, words: string[]): Idea[] {
  return rank(publicIdeas(s), (i) => ideaFields(s, i), words);
}

/* ---------- 미리보기(상단 검색창·명령 팔레트) ----------
 * 작업물과 아이디어를 한 줄로 섞어 점수 높은 순 → 최신순으로 몇 개만 보여 준다.
 * 규칙(단어 AND, 점수)은 위 검색과 같고, 비공개 글은 빠진다.
 */
export interface QuickHit {
  kind: 'work' | 'idea';
  id: number;
  title: string;
  /** 한 줄 설명: "작업물 · 유형 · 업무용", "아이디어 · 제안해요" */
  meta: string;
  path: string;
}

export function quickSearch(s: State, q: string, limit = 5): QuickHit[] {
  const words = terms(q);
  if (!words.length) return [];
  const hits: { h: QuickHit; score: number; at: string }[] = [];
  for (const w of publicWorks(s)) {
    const sc = score(workFields(s, w), words);
    if (sc) hits.push({
      h: { kind: 'work', id: w.id, title: w.title, meta: `작업물 · ${typeName(w.primaryType)} · ${DIVISIONS[w.division]}`, path: `/works/${w.id}` },
      score: sc,
      at: w.createdAt,
    });
  }
  for (const i of publicIdeas(s)) {
    const sc = score(ideaFields(s, i), words);
    if (sc) hits.push({
      h: { kind: 'idea', id: i.id, title: i.title, meta: `아이디어 · ${IDEA_KINDS[i.kind].label}`, path: `/ideas/${i.id}` },
      score: sc,
      at: i.createdAt,
    });
  }
  return hits
    .sort((a, b) => b.score - a.score || b.at.localeCompare(a.at))
    .slice(0, limit)
    .map((r) => r.h);
}

/** 검색 화면 주소 */
export const searchPath = (q: string) => (q.trim() ? `/search?${new URLSearchParams({ q: q.trim().slice(0, MAX_QUERY) })}` : '/search');

/* ---------- 검색 결과 필터(칩) ----------
 * 주소 쿼리에 담는다: div=work|nonwork, type=<대표 유형 코드>, ai=<AI 배지|external>, skill=1
 * 칩마다 보이는 개수는 "그 묶음만 빼고 나머지 필터를 건 결과"에서 센다(면 검색 방식).
 */

/** 카드에 보이는 AI 표시와 같다: 외부 스킬은 AI 배지 대신 '외부 스킬'. */
export type AiFacet = AiBadge | 'external';
export const AI_FACET_ORDER: AiFacet[] = [...AI_BADGE_ORDER, 'external'];
export const aiFacetLabel = (a: AiFacet) => (a === 'external' ? '외부 스킬' : AI_BADGES[a].label);

export interface WorkFilter {
  div?: Division;
  type?: string;
  ai?: AiFacet;
  skill?: boolean;
}

const TYPE_CODE = /^[a-z0-9_-]{1,64}$/;
const FILTER_KEYS = ['div', 'type', 'ai', 'skill'] as const;

/** 주소 쿼리에서 필터를 읽는다. 모르는 값은 버린다. */
export function readFilter(sp: URLSearchParams): WorkFilter {
  const f: WorkFilter = {};
  const div = sp.get('div');
  if (div === 'work' || div === 'nonwork') f.div = div;
  const type = sp.get('type');
  if (type && TYPE_CODE.test(type)) f.type = type;
  const ai = sp.get('ai') as AiFacet | null;
  if (ai && AI_FACET_ORDER.includes(ai)) f.ai = ai;
  if (sp.get('skill') === '1') f.skill = true;
  return f;
}

/** 필터를 주소 쿼리에 쓴다(다른 쿼리 값은 그대로 둔다). */
export function writeFilter(sp: URLSearchParams, f: WorkFilter): URLSearchParams {
  const next = new URLSearchParams(sp);
  FILTER_KEYS.forEach((k) => next.delete(k));
  if (f.div) next.set('div', f.div);
  if (f.type) next.set('type', f.type);
  if (f.ai) next.set('ai', f.ai);
  if (f.skill) next.set('skill', '1');
  return next;
}

export const activeFilterCount = (f: WorkFilter) => (f.div ? 1 : 0) + (f.type ? 1 : 0) + (f.ai ? 1 : 0) + (f.skill ? 1 : 0);

export const aiFacetOf = (w: Work): AiFacet => (w.origin === 'external' ? 'external' : w.aiBadge);
export const isSkillWork = (w: Work) => !!w.skill || w.types.some(isSkillType);

type Group = keyof WorkFilter;

function matches(w: Work, f: WorkFilter, skip?: Group): boolean {
  if (skip !== 'div' && f.div && w.division !== f.div) return false;
  if (skip !== 'type' && f.type && w.primaryType !== f.type) return false;
  if (skip !== 'ai' && f.ai && aiFacetOf(w) !== f.ai) return false;
  if (skip !== 'skill' && f.skill && !isSkillWork(w)) return false;
  return true;
}

/** 검색 결과(이미 정렬됨)에 필터를 건다. 순서는 그대로 둔다. */
export const filterWorks = (works: Work[], f: WorkFilter) => works.filter((w) => matches(w, f));

export interface FacetOption<V extends string> {
  value: V;
  /** 이 값을 고르면 나올 개수(다른 묶음 필터는 건 상태) */
  count: number;
}

export interface WorkFacets {
  div: FacetOption<Division>[];
  /** 검색 결과에 있는 대표 유형만, 많은 순 */
  type: FacetOption<string>[];
  /** 검색 결과에 있는 AI 표시만 */
  ai: FacetOption<AiFacet>[];
  /** "전체"를 골랐을 때의 개수(묶음별) */
  all: Record<'div' | 'type' | 'ai', number>;
  /** 스킬만 켰을 때의 개수 */
  skill: number;
}

function tally<V extends string>(works: Work[], f: WorkFilter, g: Group, key: (w: Work) => V): Map<V, number> {
  const m = new Map<V, number>();
  for (const w of works) if (matches(w, f, g)) m.set(key(w), (m.get(key(w)) ?? 0) + 1);
  return m;
}

/**
 * 칩 목록과 개수. 칩은 필터를 걸기 전 검색 결과에 있는 값만 만든다
 * (지금 고른 값은 결과에 없어도 남겨서 끌 수 있게 한다).
 */
export function workFacets(works: Work[], f: WorkFilter): WorkFacets {
  const present = <V extends string>(key: (w: Work) => V) => {
    const m = new Map<V, number>();
    for (const w of works) m.set(key(w), (m.get(key(w)) ?? 0) + 1);
    return m;
  };
  const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

  const divCounts = tally(works, f, 'div', (w) => w.division);
  const typeCounts = tally(works, f, 'type', (w) => w.primaryType);
  const aiCounts = tally(works, f, 'ai', aiFacetOf);

  const typeAll = present((w) => w.primaryType);
  const typeOrder = [...typeAll.keys()].sort((a, b) => typeAll.get(b)! - typeAll.get(a)! || typeName(a).localeCompare(typeName(b), 'ko'));
  if (f.type && !typeAll.has(f.type)) typeOrder.push(f.type);

  const aiAll = present(aiFacetOf);
  const aiOrder = AI_FACET_ORDER.filter((a) => aiAll.has(a) || a === f.ai);

  return {
    div: (Object.keys(DIVISIONS) as Division[]).map((value) => ({ value, count: divCounts.get(value) ?? 0 })),
    type: typeOrder.map((value) => ({ value, count: typeCounts.get(value) ?? 0 })),
    ai: aiOrder.map((value) => ({ value, count: aiCounts.get(value) ?? 0 })),
    all: { div: sum(divCounts), type: sum(typeCounts), ai: sum(aiCounts) },
    skill: works.filter((w) => matches(w, f, 'skill') && isSkillWork(w)).length,
  };
}

/**
 * 검색어를 바꿀 때 이어 갈 필터: 새 결과에 그 값을 가진 작업물이 하나도 없으면 뺀다.
 * (예: '배포'에서 유형 '스킬'을 골랐다가 '디자인'으로 바꿨는데 스킬이 없으면 유형 필터를 푼다)
 */
export function carryFilter(f: WorkFilter, works: Work[]): WorkFilter {
  const next: WorkFilter = {};
  if (f.div && works.some((w) => w.division === f.div)) next.div = f.div;
  if (f.type && works.some((w) => w.primaryType === f.type)) next.type = f.type;
  if (f.ai && works.some((w) => aiFacetOf(w) === f.ai)) next.ai = f.ai;
  if (f.skill && works.some(isSkillWork)) next.skill = true;
  return next;
}
