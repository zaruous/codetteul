/*
 * 작업물·아이디어 검색 (지금은 브라우저 안의 시안 데이터를 찾는다).
 * 서버로 옮길 때는 이 파일의 규칙을 그대로 SQL 로 옮기면 된다.
 *
 * - 띄어쓰기로 나눈 단어가 모두 들어 있어야 한다(AND). 대소문자는 구분하지 않는다.
 * - 점수: 제목 3, 유형·태그·작성자 2, 본문·프롬프트 1 을 단어마다 더한다.
 * - 정렬: 점수 높은 순 → 최신순
 */
import { AI_BADGES, DIVISIONS, IDEA_KINDS, typeName } from '../data/categories';
import { userById, type State } from '../data/store';
import type { Idea, Work } from '../data/types';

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

export function searchWorks(s: State, words: string[]): Work[] {
  return rank(s.works, (w) => [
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
  ], words);
}

export function searchIdeas(s: State, words: string[]): Idea[] {
  return rank(s.ideas, (i) => [
    i.title,
    [IDEA_KINDS[i.kind].label, i.division ? DIVISIONS[i.division] : '', author(s, i.authorId)].join(' '),
    i.bodyMd,
  ], words);
}
