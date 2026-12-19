import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Breadcrumb, Empty, KindTag, StatusTag } from '../components/Bits';
import { IconComment, IconHeart } from '../components/Icons';
import { DIVISIONS, IDEA_KINDS } from '../data/categories';
import { commentsFor, empathyCount, ideaStatus, toggleBuild, toggleEmpathy, useAppState, userById } from '../data/store';
import type { Idea, IdeaStatus } from '../data/types';
import { excerpt, fmtNum, timeAgo } from '../lib/format';

export default function IdeaListPage() {
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const sort = sp.get('sort') === 'latest' ? 'latest' : 'empathy';
  const status = (sp.get('status') ?? '') as IdeaStatus | '';
  const requestOnly = sp.get('kind') === 'request';

  const list = useMemo(() => {
    const l = s.ideas.filter((i) => (!status || ideaStatus(i) === status) && (!requestOnly || i.kind === 'request'));
    if (sort === 'latest') l.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else l.sort((a, b) => empathyCount(b) - empathyCount(a) || b.createdAt.localeCompare(a.createdAt));
    return l;
  }, [s.ideas, sort, status, requestOnly]);

  const setSort = (v: 'empathy' | 'latest') => {
    const next = new URLSearchParams(sp);
    if (v === 'latest') next.set('sort', 'latest');
    else next.delete('sort');
    setSp(next, { replace: true });
  };

  return (
    <div>
      <Breadcrumb items={requestOnly ? [{ label: '홈', to: '/' }, { label: '아이디어', to: '/ideas' }, { label: '찾아요' }] : [{ label: '홈', to: '/' }, { label: '아이디어' }]} />
      <div className="page-head">
        <h1>{requestOnly ? '찾아요' : '아이디어'}</h1>
        <p className="muted">
          {requestOnly
            ? '"이런 기능을 구현해 주세요" 하고 필요한 것을 구하는 글이에요. 만들 수 있다면 "만들어볼게요"를 눌러 주세요.'
            : '있으면 좋을 도구를 제안하거나 찾고, 만들 사람을 모아요. 완성되면 작업물과 연결돼요.'}
        </p>
      </div>

      <div className="filters">
        <div className="seg" role="group" aria-label="정렬">
          <button className={'chip' + (sort === 'empathy' ? ' active' : '')} aria-pressed={sort === 'empathy'} onClick={() => setSort('empathy')}>
            공감순
          </button>
          <button className={'chip' + (sort === 'latest' ? ' active' : '')} aria-pressed={sort === 'latest'} onClick={() => setSort('latest')}>
            최신순
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <Empty>{requestOnly ? `아직 ${IDEA_KINDS.request.label} 글이 없어요.` : '조건에 맞는 아이디어가 없어요.'}</Empty>
      ) : (
        <ul className="idea-list">
          {list.map((i) => (
            <IdeaItem key={i.id} idea={i} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function EmpathyButton({ idea }: { idea: Idea }) {
  const s = useAppState();
  const on = idea.empathizers.includes(s.me);
  return (
    <button className={'empathy-btn' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggleEmpathy(idea.id)} aria-label={`공감 ${empathyCount(idea)}개${on ? ', 공감함' : ''}`}>
      <IconHeart size={20} filled={on} />
      <span>{fmtNum(empathyCount(idea))}</span>
      <small>공감</small>
    </button>
  );
}

export function BuildButton({ idea }: { idea: Idea }) {
  const s = useAppState();
  if (idea.workId) return null;
  const mine = idea.builders.includes(s.me);
  return (
    <button className={'btn' + (mine ? '' : ' btn-outline-accent')} aria-pressed={mine} onClick={() => toggleBuild(idea.id)}>
      {mine ? '만들기 취소' : '만들어볼게요'}
    </button>
  );
}

export function IdeaItem({ idea }: { idea: Idea }) {
  const s = useAppState();
  const st = ideaStatus(idea);
  const work = idea.workId ? s.works.find((w) => w.id === idea.workId) : undefined;
  const builders = idea.builders.map((b) => userById(s, b).name);
  return (
    <li className="idea-item">
      <EmpathyButton idea={idea} />
      <div className="idea-body">
        <div className="tags">
          <KindTag kind={idea.kind} />
          <StatusTag status={st} />
          {idea.division && <span className="type-tag">{DIVISIONS[idea.division]}</span>}
        </div>
        <Link to={`/ideas/${idea.id}`} className="idea-title">
          {idea.title}
        </Link>
        <p className="idea-excerpt">{excerpt(idea.bodyMd)}</p>
        <div className="meta">
          <span>{userById(s, idea.authorId).name}</span>
          <span>{timeAgo(idea.createdAt)}</span>
          <span className="meta-icon">
            <IconComment size={15} /> {commentsFor(s, 'idea', idea.id).length}
          </span>
        </div>
        {st === 'in_progress' && <p className="progress-note">{builders.join(', ')} 님이 만들고 있어요</p>}
        {work && (
          <p className="progress-note done">
            완성된 작업물: <Link to={`/works/${work.id}`}>{work.title}</Link>
          </p>
        )}
      </div>
      <div className="idea-actions">
        <BuildButton idea={idea} />
      </div>
    </li>
  );
}
