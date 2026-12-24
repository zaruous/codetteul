/**
 * 아이디어 추가 기능: 찾아요 답변 채택, 중복 아이디어 합치기(병합).
 * store.ts 는 patchState·makeNotices 만 빌려 쓰고, 규칙은 여기 모아 둔다(서버 연결 때 API 호출로 바꾼다).
 */
import { currentState, makeNotices, patchState, type State } from './store';
import type { Comment, Idea } from './types';

const now = () => new Date().toISOString();

/* ---------- 답변 채택(찾아요) ---------- */

/** 채택된 댓글. 댓글이 지워졌으면 없는 것으로 본다 */
export function acceptedComment(s: State, idea: Idea): Comment | undefined {
  if (!idea.answer) return undefined;
  return s.comments.find((c) => c.id === idea.answer!.commentId && c.target === 'idea' && c.targetId === idea.id);
}

/** 찾아요 글이 채택된 답변으로 해결됐는지. 상태(모집 중·진행 중·완성)와는 따로 보여 준다 */
export const isSolved = (s: State, idea: Idea) => idea.kind === 'request' && !!acceptedComment(s, idea);

/** 채택할 수 있는 사람: 찾아요 글의 작성자와 관리자. 합쳐진 글에서는 못 한다 */
export const canAccept = (s: State, idea: Idea) => idea.kind === 'request' && !idea.merge && !idea.mod && (idea.authorId === s.me || s.admin);

/** 답변을 채택한다(하나만, 다른 걸 고르면 바뀐다). 실패하면 이유를 돌려준다 */
export function acceptAnswer(ideaId: number, commentId: number): string | null {
  const s = currentState();
  const idea = s.ideas.find((i) => i.id === ideaId);
  if (!idea) return '아이디어를 찾을 수 없어요.';
  if (idea.kind !== 'request') return '찾아요 글에서만 답변을 고를 수 있어요.';
  if (!canAccept(s, idea)) return '글쓴이나 관리자만 답변을 고를 수 있어요.';
  const c = s.comments.find((x) => x.id === commentId && x.target === 'idea' && x.targetId === ideaId);
  if (!c) return '댓글을 찾을 수 없어요.';
  if (idea.answer?.commentId === commentId && acceptedComment(s, idea)) return '이미 고른 답변이에요.';
  const notices = makeNotices([c.authorId], { kind: 'answer_accepted', actorId: s.me, target: 'idea', targetId: ideaId });
  patchState((st) => ({
    ...st,
    ideas: st.ideas.map((i) => (i.id === ideaId ? { ...i, answer: { commentId, at: now(), by: st.me } } : i)),
    notices: [...st.notices, ...notices],
  }));
  return null;
}

/** 채택을 취소한다(알림은 보내지 않는다) */
export function unacceptAnswer(ideaId: number): string | null {
  const s = currentState();
  const idea = s.ideas.find((i) => i.id === ideaId);
  if (!idea?.answer) return '고른 답변이 없어요.';
  if (!canAccept(s, idea)) return '글쓴이나 관리자만 취소할 수 있어요.';
  patchState((st) => ({ ...st, ideas: st.ideas.map((i) => (i.id === ideaId ? { ...i, answer: undefined } : i)) }));
  return null;
}

/** 답변 댓글 속 링크: 작업물 주소(/works/숫자)를 먼저, 없으면 첫 http(s) 주소 */
export function answerLink(s: State, body: string): { to: string; label: string; internal: boolean } | null {
  const m = body.match(/\/works\/(\d+)/);
  if (m) {
    const w = s.works.find((x) => x.id === Number(m[1]) && !x.mod);
    if (w) return { to: `/works/${w.id}`, label: w.title, internal: true };
  }
  const u = body.match(/https?:\/\/[^\s<>()]+/);
  if (u) {
    const url = u[0].replace(/[.,!?]+$/, '');
    return { to: url, label: url, internal: false };
  }
  return null;
}

/* ---------- 합치기(병합) ---------- */

/** 이 아이디어로 합쳐진 아이디어들 */
export const mergedInto = (s: State, ideaId: number) => s.ideas.filter((i) => i.merge?.into === ideaId);

/** 합칠 대상으로 고를 수 있는 아이디어: 자기 자신·합쳐진 글·비공개 글 제외 */
export const mergeCandidates = (s: State, source: Idea) => s.ideas.filter((i) => i.id !== source.id && !i.merge && !i.mod);

/**
 * 관리자: source 를 target 으로 합친다.
 * - source 는 목록·보드·검색에서 빠지고, 주소로 열면 안내 띠를 보여 준다(댓글·본문은 그대로 남는다).
 * - source 에 공감한 사람 중 target 에 아직 공감하지 않은 사람만 target 에 더한다(두 번 세지 않음). 시드 공감 수도 더한다.
 * - 합친 기록(누가·언제·더한 공감)을 source.merge 에 남겨 되돌릴 수 있게 한다.
 * - 한 단계만: 합쳐진 글로 합치거나, 다른 글이 합쳐진 글을 또 합칠 수 없다.
 */
export function mergeIdea(sourceId: number, targetId: number): string | null {
  const s = currentState();
  if (!s.admin) return '관리자만 합칠 수 있어요.';
  const src = s.ideas.find((i) => i.id === sourceId);
  const dst = s.ideas.find((i) => i.id === targetId);
  if (!src) return '합칠 아이디어를 찾을 수 없어요.';
  if (!dst) return '남길 아이디어를 찾을 수 없어요.';
  if (src.id === dst.id) return '같은 아이디어로는 합칠 수 없어요.';
  if (src.merge) return '이미 합쳐진 아이디어예요.';
  if (dst.merge) return '남길 아이디어가 이미 다른 글로 합쳐져 있어요.';
  if (dst.mod) return '비공개 아이디어로는 합칠 수 없어요.';
  if (mergedInto(s, src.id).length) return '이 아이디어로 합쳐진 글이 있어요. 그 합치기를 먼저 되돌려 주세요.';
  const added = src.empathizers.filter((u) => !dst.empathizers.includes(u));
  const at = now();
  const notices = makeNotices([src.authorId], { kind: 'idea_merged', actorId: s.me, target: 'idea', targetId: src.id, ideaId: dst.id });
  patchState((st) => ({
    ...st,
    ideas: st.ideas.map((i) =>
      i.id === src.id
        ? { ...i, merge: { into: dst.id, at, by: st.me, addedEmpathizers: added, addedSeed: src.seedEmpathy } }
        : i.id === dst.id
          ? { ...i, empathizers: [...i.empathizers, ...added], seedEmpathy: i.seedEmpathy + src.seedEmpathy }
          : i,
    ),
    notices: [...st.notices, ...notices],
  }));
  return null;
}

/** 관리자: 합치기를 되돌린다. 합칠 때 더한 공감만 target 에서 뺀다 */
export function unmergeIdea(sourceId: number): string | null {
  const s = currentState();
  if (!s.admin) return '관리자만 되돌릴 수 있어요.';
  const src = s.ideas.find((i) => i.id === sourceId);
  if (!src?.merge) return '합쳐진 아이디어가 아니에요.';
  const m = src.merge;
  patchState((st) => ({
    ...st,
    ideas: st.ideas.map((i) =>
      i.id === src.id
        ? { ...i, merge: undefined }
        : i.id === m.into
          ? { ...i, empathizers: i.empathizers.filter((u) => !m.addedEmpathizers.includes(u)), seedEmpathy: Math.max(0, i.seedEmpathy - m.addedSeed) }
          : i,
    ),
  }));
  return null;
}
