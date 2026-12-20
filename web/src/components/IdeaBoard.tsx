import { Link } from 'react-router-dom';
import { KindTag } from './Bits';
import { SolvedTag } from './IdeaExtras';
import { IconComment, IconHeart } from './Icons';
import { canSee, commentsFor, empathyCount, ideaStatus, ideaStatusChangedAt, useAppState } from '../data/store';
import type { Idea, IdeaStatus } from '../data/types';
import { fmtNum, timeAgo } from '../lib/format';

const COLUMNS: { status: IdeaStatus; label: string; empty: string }[] = [
  { status: 'open', label: '모집 중', empty: '모집 중인 아이디어가 없어요.' },
  { status: 'in_progress', label: '진행 중', empty: '만들고 있는 아이디어가 없어요.' },
  { status: 'done', label: '완성', empty: '아직 완성된 아이디어가 없어요.' },
];

/**
 * 아이디어 보드: 모집 중 · 진행 중 · 완성 세 칸. 칸 안은 상태가 최근 바뀐 순.
 * 상태 바꾸기(만들어볼게요, 작업물 연결)는 상세 화면에서만 한다. 끌어서 옮기기 없음.
 */
export default function IdeaBoard({ ideas, statusFilter, clearStatusTo }: { ideas: Idea[]; statusFilter: IdeaStatus | ''; clearStatusTo: string }) {
  const s = useAppState();

  const byStatus = (st: IdeaStatus) =>
    ideas
      .filter((i) => ideaStatus(i) === st)
      .sort((a, b) => ideaStatusChangedAt(b).localeCompare(ideaStatusChangedAt(a)) || empathyCount(b) - empathyCount(a));

  return (
    <div className="idea-board">
      {COLUMNS.map((col) => {
        const hidden = !!statusFilter && statusFilter !== col.status;
        const items = hidden ? [] : byStatus(col.status);
        const headingId = `idea-board-${col.status}`;
        return (
          <section key={col.status} className={`board-col board-col-${col.status}`} aria-labelledby={headingId}>
            <h2 id={headingId} className="board-col-head">
              <span className="board-col-dot" aria-hidden="true" />
              {col.label}
              <span className="board-count">
                {hidden ? '-' : fmtNum(items.length)}
                <span className="sr-only">{hidden ? ', 필터로 가림' : '개'}</span>
              </span>
            </h2>
            {hidden ? (
              <p className="board-empty">
                다른 상태만 보고 있어요. <Link to={clearStatusTo}>모든 상태 보기</Link>
              </p>
            ) : items.length === 0 ? (
              <p className="board-empty">{col.empty}</p>
            ) : (
              <ul className="board-cards">
                {items.map((i) => (
                  <BoardCard key={i.id} idea={i} commentCount={commentsFor(s, 'idea', i.id).length} work={i.workId ? s.works.find((w) => w.id === i.workId && canSee(s, w)) : undefined} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function BoardCard({ idea, commentCount, work }: { idea: Idea; commentCount: number; work?: { id: number; title: string } }) {
  const st = ideaStatus(idea);
  const at = ideaStatusChangedAt(idea);
  const when = st === 'done' ? '완성' : st === 'in_progress' ? '시작' : idea.statusChangedAt ? '다시 모집' : '올림';
  return (
    <li className="board-card">
      <div className="tags">
        <KindTag kind={idea.kind} />
        <SolvedTag idea={idea} />
      </div>
      <Link to={`/ideas/${idea.id}`} className="board-card-title">
        {idea.title}
      </Link>
      <div className="meta">
        <span className="meta-icon">
          <IconHeart size={14} />
          <span className="sr-only">공감</span> {fmtNum(empathyCount(idea))}
        </span>
        <span className="meta-icon">
          <IconComment size={14} />
          <span className="sr-only">댓글</span> {fmtNum(commentCount)}
        </span>
        {st === 'in_progress' && <span>{fmtNum(idea.builders.length)}명 만드는 중</span>}
        <time dateTime={at}>
          {timeAgo(at)} {when}
        </time>
      </div>
      {work && (
        <p className="board-card-work">
          완성된 작업물: <Link to={`/works/${work.id}`}>{work.title}</Link>
        </p>
      )}
    </li>
  );
}
