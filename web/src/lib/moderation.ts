/** 비공개 사유·처리 이름 */
import type { ModAction, ModReason } from '../data/types';

export const MOD_REASONS: Record<ModReason, { label: string; desc: string }> = {
  off_topic: { label: '취지에 맞지 않음', desc: 'AI와 함께 만든 작업물·아이디어 공유라는 취지와 거리가 있어요' },
  sensitive: { label: '민감 정보·보안', desc: '비밀번호, 토큰, 개인정보, 내부 주소 같은 정보가 보여요' },
  license: { label: '저작권·라이선스', desc: '남의 코드나 자료를 출처·라이선스 없이 올렸어요' },
  abuse: { label: '부적절한 표현', desc: '비방, 차별, 불쾌한 표현이 있어요' },
  other: { label: '기타', desc: '그 밖의 이유(설명에 자세히 적어 주세요)' },
};

export const MOD_REASON_ORDER: ModReason[] = ['off_topic', 'sensitive', 'license', 'abuse', 'other'];

export const MOD_ACTIONS: Record<ModAction, string> = {
  hide: '비공개로 바꿈',
  edit: '작성자가 고침',
  request: '재검토 요청',
  restore: '다시 공개',
  keep: '비공개 유지',
};
