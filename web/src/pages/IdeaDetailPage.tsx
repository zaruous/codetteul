import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Breadcrumb, KindTag, StatusTag } from '../components/Bits';
import { Comments } from '../components/Comments';
import { MarkdownView } from '../components/Markdown';
import { DIVISIONS } from '../data/categories';
import { canSee, ideaStatus, linkIdeaToWork, showToast, useAppState, userById } from '../data/store';
import { fmtDate } from '../lib/format';
import { BuildButton, EmpathyButton } from './IdeaListPage';
import { AdminHideCard, HiddenPostNotice, ModBanner } from '../components/Moderation';
import NotFoundPage from './NotFoundPage';
import { PersonLink } from '../components/PersonLink';
import { AcceptedAnswerBox, AdminMergeCard, MergedBanner, MergedFromList, SolvedTag } from '../components/IdeaExtras';

export default function IdeaDetailPage() {
  const { id } = useParams();
  const s = useAppState();
  const idea = s.ideas.find((i) => i.id === Number(id));
  const [pick, setPick] = useState('');
  if (!idea) return <NotFoundPage />;
  if (!canSee(s, idea)) return <HiddenPostNotice kind="idea" />;

  const st = ideaStatus(idea);
  const work = idea.workId ? s.works.find((w) => w.id === idea.workId && canSee(s, w)) : undefined;
  const iAmBuilder = idea.builders.includes(s.me);
  const myWorks = s.works.filter((w) => w.authorId === s.me && !w.ideaId);

  return (
    <article className="detail">
      <Breadcrumb items={[{ label: '홈', to: '/' }, { label: '아이디어', to: '/ideas' }, ...(idea.kind === 'request' ? [{ label: '찾아요', to: '/ideas?kind=request' }] : []), { label: '아이디어' }]} />
      <ModBanner kind="idea" post={idea} />
      <MergedBanner idea={idea} />
      <header className="detail-head">
        <div className="tags">
          <KindTag kind={idea.kind} />
          <StatusTag status={st} />
          <SolvedTag idea={idea} />
          {idea.division && <span className="type-tag">{DIVISIONS[idea.division]}</span>}
        </div>
        <h1>{idea.title}</h1>
        <div className="meta meta-lg">
          <span>
            <PersonLink id={idea.authorId} strong team />
          </span>
          <span>{fmtDate(idea.createdAt)}</span>
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="section">
            <MarkdownView source={idea.bodyMd} />
            <MergedFromList idea={idea} />
          </section>
          <AcceptedAnswerBox idea={idea} />
          <Comments target="idea" targetId={idea.id} />
        </div>

        <aside className="detail-side">
          {/* 합쳐진 글에서는 공감·만들기를 남는 글에서 하도록 막는다 */}
          {!idea.merge && (
            <div className="side-card idea-side">
              <EmpathyButton idea={idea} />
              <BuildButton idea={idea} />
            </div>
          )}

          <div className="side-card">
            <h2 className="side-title">진행 상황</h2>
            {work ? (
              <>
                <p>완성됐어요.</p>
                <Link to={`/works/${work.id}`} className="side-link">
                  {work.title}
                </Link>
              </>
            ) : idea.builders.length ? (
              <ul className="builder-list">
                {idea.builders.map((b) => (
                  <li key={b}>
                    <span className="avatar-sm" aria-hidden="true">
                      {userById(s, b).name.slice(0, 1)}
                    </span>
                    <PersonLink id={b} team />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">아직 만드는 사람이 없어요. "만들어볼게요"를 눌러 시작을 알려 주세요.</p>
            )}
          </div>

          {iAmBuilder && !work && !idea.merge && (
            <div className="side-card">
              <h2 className="side-title">완성했나요?</h2>
              <Link to={`/new?tab=work&idea=${idea.id}`} className="btn btn-primary btn-block">
                작업물 올리고 연결하기
              </Link>
              {myWorks.length > 0 && (
                <div className="link-existing">
                  <label htmlFor="link-work" className="hint">
                    이미 올린 작업물과 연결
                  </label>
                  <select id="link-work" className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
                    <option value="">작업물 선택</option>
                    {myWorks.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn btn-block"
                    disabled={!pick}
                    onClick={() => {
                      linkIdeaToWork(idea.id, Number(pick));
                      showToast('작업물과 연결했어요');
                    }}
                  >
                    연결하기
                  </button>
                </div>
              )}
            </div>
          )}
          <AdminMergeCard idea={idea} />
          <AdminHideCard kind="idea" post={idea} />
        </aside>
      </div>
    </article>
  );
}
