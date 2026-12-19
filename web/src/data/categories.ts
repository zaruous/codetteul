import type { AiBadge, Division, TypeDef } from './types';

export const DIVISIONS: Record<Division, string> = {
  work: '업무용',
  nonwork: '비업무용',
};

export const TYPES: TypeDef[] = [
  { code: 'automation', division: 'work', name: '업무 자동화 툴' },
  { code: 'module', division: 'work', name: '시스템 모듈' },
  { code: 'library', division: 'work', name: '공통 라이브러리' },
  { code: 'infra', division: 'work', name: '인프라와 DevOps' },
  { code: 'data-ai', division: 'work', name: '데이터와 AI' },
  { code: 'docs', division: 'work', name: '문서와 가이드' },
  { code: 'side', division: 'nonwork', name: '사이드 프로젝트' },
  { code: 'productivity', division: 'nonwork', name: '개발 생산성' },
  { code: 'study', division: 'nonwork', name: '학습과 스터디' },
  { code: 'ai-lab', division: 'nonwork', name: 'AI 실험' },
  { code: 'fun', division: 'nonwork', name: '게임과 재미' },
];

export const MAX_TYPES = 3;

export const typeName = (code: string) => TYPES.find((t) => t.code === code)?.name ?? code;
export const typeDef = (code: string) => TYPES.find((t) => t.code === code);
export const typesOf = (d: Division) => TYPES.filter((t) => t.division === d);

export const AI_BADGES: Record<AiBadge, { label: string; desc: string; defaultRatio: number }> = {
  ai_generated: { label: 'AI 생성', desc: '대부분을 AI가 만들고 사람이 검토했어요', defaultRatio: 80 },
  ai_assisted: { label: 'AI 보조', desc: '사람이 주도하고 AI가 일부를 도왔어요', defaultRatio: 40 },
  handmade: { label: '직접 제작', desc: 'AI 없이 직접 만들었어요', defaultRatio: 0 },
};

export const AI_BADGE_ORDER: AiBadge[] = ['ai_generated', 'ai_assisted', 'handmade'];

export const AI_TOOLS = ['Claude', 'ChatGPT', 'GitHub Copilot', 'Cursor', 'Gemini'];
