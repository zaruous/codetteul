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
  ideaId?: number;
  /** 없으면 mine */
  origin?: Origin;
  skill?: SkillInfo;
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
