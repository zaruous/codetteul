/**
 * 알림 한 줄 문구와 이동할 주소.
 * 제목은 받침에 따라 조사가 달라지므로 문장(lead)에 넣지 않고 따로 보여 준다.
 */
import type { State } from '../data/store';
import { userById } from '../data/store';
import type { Notice } from '../data/types';

export interface NoticeView {
  lead: string;
  title: string;
  to: string;
}

export function noticeView(s: State, n: Notice): NoticeView {
  const actor = userById(s, n.actorId).name;
  if (n.kind === 'comment') {
    if (n.target === 'work') {
      const w = s.works.find((x) => x.id === n.targetId);
      return { lead: `${actor} 님이 내 작업물에 댓글을 남겼어요`, title: w?.title ?? '삭제된 작업물', to: `/works/${n.targetId}` };
    }
    const i = s.ideas.find((x) => x.id === n.targetId);
    return { lead: `${actor} 님이 내 아이디어에 댓글을 남겼어요`, title: i?.title ?? '삭제된 아이디어', to: `/ideas/${n.targetId}` };
  }
  if (n.kind === 'mod_hidden' || n.kind === 'mod_restored' || n.kind === 'mod_kept') {
    const post = n.target === 'work' ? s.works.find((x) => x.id === n.targetId) : s.ideas.find((x) => x.id === n.targetId);
    const w = n.target === 'work';
    const lead =
      n.kind === 'mod_hidden'
        ? `관리자가 ${w ? '내 작업물을' : '내 아이디어를'} 비공개로 바꿨어요. 사유를 보고 고친 뒤 재검토를 요청해 주세요`
        : n.kind === 'mod_restored'
          ? `${w ? '내 작업물이' : '내 아이디어가'} 다시 공개됐어요`
          : `재검토 결과 ${w ? '내 작업물은' : '내 아이디어는'} 비공개로 남아요. 관리자 답변을 확인해 주세요`;
    return { lead, title: post?.title ?? (n.target === 'work' ? '삭제된 작업물' : '삭제된 아이디어'), to: `/${n.target === 'work' ? 'works' : 'ideas'}/${n.targetId}` };
  }
  if (n.kind === 'answer_accepted') {
    const i = s.ideas.find((x) => x.id === n.targetId);
    return { lead: `${actor} 님이 내 댓글을 해결 답변으로 골랐어요`, title: i?.title ?? '삭제된 아이디어', to: `/ideas/${n.targetId}` };
  }
  if (n.kind === 'idea_merged') {
    // 내 글로 보내면 맨 위 안내 띠에서 남는 아이디어로 이어 간다
    const mine = s.ideas.find((x) => x.id === n.targetId);
    return { lead: '관리자가 내 아이디어를 비슷한 아이디어와 합쳤어요. 공감은 남는 글로 옮겨졌어요', title: mine?.title ?? '삭제된 아이디어', to: `/ideas/${n.targetId}` };
  }
  const idea = s.ideas.find((x) => x.id === n.targetId);
  const title = idea?.title ?? '삭제된 아이디어';
  const whose = idea?.authorId === n.userId ? '내 아이디어' : idea?.builders.includes(n.userId) ? '만들기로 한 아이디어' : '공감한 아이디어';
  if (n.kind === 'idea_build') return { lead: `${actor} 님이 ${whose}를 만들기 시작했어요`, title, to: `/ideas/${n.targetId}` };
  return { lead: `${whose}가 ${actor} 님의 작업물로 완성됐어요`, title, to: n.workId ? `/works/${n.workId}` : `/ideas/${n.targetId}` };
}
