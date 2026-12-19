export type Division = 'work' | 'nonwork';
export type AiBadge = 'ai_generated' | 'ai_assisted' | 'handmade';
export type IdeaStatus = 'open' | 'in_progress' | 'done';

export interface TypeDef {
  code: string;
  division: Division;
  name: string;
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
}

export interface Idea {
  id: number;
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
