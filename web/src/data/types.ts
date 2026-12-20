export type Division = 'work' | 'nonwork';
export type AiBadge = 'ai_generated' | 'ai_assisted' | 'handmade';
export type IdeaStatus = 'open' | 'in_progress' | 'done';
/** propose = 제안해요(내 아이디어를 나눔), request = 찾아요(이런 기능을 구현해 주세요) */
export type IdeaKind = 'propose' | 'request';

/** mine = 내가 만든 것, external = 남이 만든 스킬 소개(랭킹에서 빠진다) */
export type Origin = 'mine' | 'external';

export interface SkillComponents {
  skills: number;
  commands: number;
  agents: number;
  hooks: boolean;
  mcp: boolean;
}

/** 스킬 유형 작업물의 Claude Code 설치 정보 */
export interface SkillInfo {
  /** 설치 이름(플러그인 이름) */
  plugin: string;
  /** 설치 목록: GitHub owner/repo 또는 https://…/marketplace.json */
  marketplace: string;
  version?: string;
  components?: SkillComponents;
  /** 외부 스킬의 원작자와 라이선스 */
  author?: string;
  license?: string;
  /** 이렇게 불러 쓰세요(호출 예시). 줄에 --- 만 적어 나눈다 */
  usage: string;
}

export interface TypeDef {
  code: string;
  division: Division;
  name: string;
  /** false = 숨김. 메뉴와 올리기 화면에서 빠지고, 기존 작업물에는 이름이 그대로 보인다. */
  active: boolean;
}

export interface User {
  id: string;
  name: string;
  team: string;
}

export interface ZipInfo {
  name: string;
  size: number;
}

export interface Work {
  id: number;
  title: string;
  bodyMd: string;
  division: Division;
  /** 최대 3개, primaryType 포함 */
  types: string[];
  primaryType: string;
  aiBadge: AiBadge;
  gitlabUrl?: string;
  zip?: ZipInfo;
  aiTools: string[];
  prompts: string;
  authorId: string;
  createdAt: string;
  /** 캡처 이미지 주소. /files/:id 또는 data URL */
  images: string[];
  /** 날짜별 조회수 'YYYY-MM-DD' -> 사람 수(사람당 하루 1회) */
  viewsByDay: Record<string, number>;
  /** 날짜별 받은 별점 'YYYY-MM-DD' -> [개수, 점수 합] */
  ratingsByDay: Record<string, [number, number]>;
  viewsTotal: number;
  ratingSum: number;
  ratingCount: number;
  /** 점수별 평가 수 [1점, 2점, 3점, 4점, 5점]. 합은 ratingCount, 가중합은 ratingSum 과 같다. 없으면 평가 없음으로 본다 */
  ratingDist?: RatingDist;
  /**
   * 스킬 설치 수(설치 명령을 복사한 사람 수). 같은 사람이 같은 작업물을 하루에 여러 번 복사해도 1번,
   * 작성자 본인 복사는 세지 않는다. 스킬(skill 이 있는) 작업물만 쓴다.
   */
  installsTotal?: number;
  /** 날짜별 설치 수 'YYYY-MM-DD' -> 사람 수 */
  installsByDay?: Record<string, number>;
  ideaId?: number;
  /** 없으면 mine */
  origin?: Origin;
  skill?: SkillInfo;
  /** 관리자가 비공개로 바꾼 상태. 없으면 공개 */
  mod?: Moderation;
  /** 비공개·재검토 처리 기록(다시 공개된 뒤에도 남는다) */
  modLog?: ModEvent[];
  /** 작성자가 마지막으로 고친 시각 */
  updatedAt?: string;
}

export interface Idea {
  id: number;
  kind: IdeaKind;
  title: string;
  bodyMd: string;
  division?: Division;
  authorId: string;
  createdAt: string;
  /** 시드용 공감 수(가짜 사용자 몫) */
  seedEmpathy: number;
  /** 실제 사용자 공감 */
  empathizers: string[];
  /** "만들어볼게요"를 누른 사람 */
  builders: string[];
  workId?: number;
  /** 상태(모집 중·진행 중·완성)가 마지막으로 바뀐 시각. 없으면 createdAt 으로 본다. */
  statusChangedAt?: string;
  mod?: Moderation;
  modLog?: ModEvent[];
  updatedAt?: string;
  /** 찾아요: 작성자(또는 관리자)가 "이걸로 해결됐어요"로 고른 댓글. 상태(ideaStatus)와는 따로 본다 */
  answer?: AcceptedAnswer;
  /** 관리자가 다른 아이디어로 합친 기록. 있으면 목록·보드·검색에서 빠지고 주소로만 열린다 */
  merge?: IdeaMerge;
}

export interface AcceptedAnswer {
  commentId: number;
  at: string;
  /** 고른 사람(작성자 또는 관리자) */
  by: string;
}

export interface IdeaMerge {
  /** 남는 아이디어 */
  into: number;
  at: string;
  /** 합친 관리자 */
  by: string;
  /** 합칠 때 남는 아이디어에 새로 더한 공감한 사람(이미 공감한 사람은 빼서 두 번 세지 않는다). 되돌릴 때 이만큼 뺀다 */
  addedEmpathizers: string[];
  /** 합칠 때 남는 아이디어에 더한 시드 공감 수 */
  addedSeed: number;
}

export interface Comment {
  id: number;
  target: 'work' | 'idea';
  targetId: number;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface Draft {
  id: string;
  kind: 'work' | 'idea';
  title: string;
  payload: unknown;
  updatedAt: string;
}

/**
 * 알림 종류
 * - comment: 내 작업물·아이디어에 새 댓글
 * - idea_build: 내가 올렸거나 공감한 아이디어에 누가 "만들어볼게요"를 누름
 * - idea_done: 내가 올렸거나 공감했거나 만들기로 한 아이디어에 완성 작업물이 연결됨
 * - mod_hidden / mod_restored / mod_kept: 내 글을 관리자가 비공개로 바꿈 / 다시 공개함 / 재검토 뒤 비공개 유지
 * - answer_accepted: 찾아요 글에 남긴 내 댓글이 해결 답변으로 채택됨
 * - idea_merged: 내 아이디어가 관리자에 의해 다른 아이디어로 합쳐짐(ideaId = 남는 아이디어)
 */
export type NoticeKind = 'comment' | 'idea_build' | 'idea_done' | 'mod_hidden' | 'mod_restored' | 'mod_kept' | 'answer_accepted' | 'idea_merged';

export interface Notice {
  id: string;
  /** 받는 사람 */
  userId: string;
  kind: NoticeKind;
  /** 알림을 만든 행동을 한 사람 */
  actorId: string;
  target: 'work' | 'idea';
  targetId: number;
  /** idea_done 일 때 연결된 작업물 */
  workId?: number;
  /** idea_merged 일 때 남는 아이디어 */
  ideaId?: number;
  createdAt: string;
  read: boolean;
}

/* ---------- 게시물 비공개(관리자 조치)와 재검토 ---------- */

/** 비공개 사유 분류 */
export type ModReason = 'off_topic' | 'sensitive' | 'license' | 'abuse' | 'other';

/**
 * hidden = 비공개(작성자가 고친 뒤 재검토를 요청할 수 있음)
 * review = 재검토 요청됨(관리자가 볼 때까지 계속 비공개)
 */
export type ModStatus = 'hidden' | 'review';

export interface Moderation {
  status: ModStatus;
  reason: ModReason;
  /** 관리자가 적은 사유 설명 */
  note: string;
  hiddenAt: string;
  hiddenBy: string;
  /** 비공개 유지로 돌려보낼 때 관리자가 남긴 답변 */
  reply?: string;
  /** 마지막 관리자 결정 시각(비공개 또는 비공개 유지). 이 뒤에 고쳐야 재검토를 요청할 수 있다 */
  decidedAt: string;
  /** 작성자가 결정 뒤에 고친 시각 */
  editedAt?: string;
  /** 재검토 요청 */
  request?: { note: string; at: string };
}

export type ModAction = 'hide' | 'edit' | 'request' | 'restore' | 'keep';

export interface ModEvent {
  at: string;
  by: string;
  action: ModAction;
  reason?: ModReason;
  note?: string;
}

/** 점수별 평가 수 [1점, 2점, 3점, 4점, 5점] */
export type RatingDist = [number, number, number, number, number];

/**
 * 이주의 작업물(관리자 추천). week 는 그 주 월요일 'YYYY-MM-DD'(랭킹 주간과 같은 ISO 주).
 * 한 주에 최대 3개.
 */
export interface FeaturedPick {
  workId: number;
  week: string;
  /** 고른 관리자 */
  by: string;
  at: string;
  /** 고른 이유 한 줄(선택) */
  note?: string;
}
