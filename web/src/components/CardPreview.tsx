import { useMemo } from 'react';
import { useAppState } from '../data/store';
import type { AiBadge, Division, Work } from '../data/types';
import { WorkCard } from './WorkCard';

/** 미리보기에 필요한 폼 값 */
export interface CardPreviewInput {
  title: string;
  division: Division;
  types: string[];
  primaryType: string;
  aiBadge: AiBadge;
  images: string[];
  external: boolean;
}

/** 지금 폼 값으로 만든 임시 작업물. 숫자는 모두 0 */
function previewWork(f: CardPreviewInput, me: string, now: string): Work {
  return {
    id: 0,
    title: f.title.trim() || '제목을 적으면 여기에 보여요',
    bodyMd: '',
    division: f.division,
    types: f.types,
    primaryType: f.primaryType || f.types[0] || '',
    aiBadge: f.aiBadge,
    aiTools: [],
    prompts: '',
    authorId: me,
    createdAt: now,
    images: f.images.slice(0, 1),
    viewsByDay: {},
    ratingsByDay: {},
    viewsTotal: 0,
    ratingSum: 0,
    ratingCount: 0,
    origin: f.external ? 'external' : 'mine',
  };
}

function PreviewBody({ f }: { f: CardPreviewInput }) {
  const s = useAppState();
  // 작성 중에는 "방금 전"으로 보이게 한 번만 정한다
  const now = useMemo(() => new Date().toISOString(), []);
  const work = previewWork(f, s.me, now);
  return (
    <>
      <p className="hint card-preview-hint">목록에서 이렇게 보여요. 첫 번째 캡처가 썸네일이 돼요.</p>
      {/* 진짜 카드를 그대로 쓰되, 없는 글로 가는 링크라 누르거나 Tab 으로 들어가지 않게 막는다 */}
      <div className="card-preview-frame" role="img" aria-label={`카드 미리보기: ${work.title}`}>
        <div inert>
          <WorkCard work={work} />
        </div>
      </div>
    </>
  );
}

/** 넓은 화면: 폼 옆에 붙어 따라오는 칸 */
export function CardPreviewSide({ f }: { f: CardPreviewInput }) {
  return (
    <aside className="card-preview card-preview-side" aria-labelledby="card-preview-title">
      <h2 id="card-preview-title" className="card-preview-title">
        카드 미리보기
      </h2>
      <PreviewBody f={f} />
    </aside>
  );
}

/** 좁은 화면: 올리기 버튼 위에 접어 두는 칸 */
export function CardPreviewFold({ f }: { f: CardPreviewInput }) {
  return (
    <details className="card-preview card-preview-fold">
      <summary>카드 미리보기</summary>
      <PreviewBody f={f} />
    </details>
  );
}
