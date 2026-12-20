import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Breadcrumb, Empty } from '../components/Bits';
import { IconPin } from '../components/Icons';
import { WorkCard } from '../components/WorkCard';
import { canSee, pinWork, useAppState } from '../data/store';
import { fmtNum } from '../lib/format';
import { useTabs } from '../lib/useTabs';
import { IdeaItem } from './IdeaListPage';
import NotFoundPage from './NotFoundPage';
import '../styles/people.css';

type Tab = 'works' | 'ideas' | 'liked' | 'building';

/** 사람 페이지: 그 사람의 작업물·아이디어, 받은 별점, 대표 작업물. 내 페이지에는 공감·만들기로 한 아이디어를 더한다. */
export default function PersonPage() {
  const s = useAppState();
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const user = s.users.find((u) => u.id === id);
  const mine = id === s.me;
  const tabKeys: Tab[] = mine ? ['works', 'ideas', 'liked', 'building'] : ['works', 'ideas'];
  const tab = (tabKeys.find((k) => k === sp.get('tab')) ?? 'works') as Tab;
  const { tabProps, panelProps } = useTabs({
    keys: tabKeys,
    selected: tab,
    onSelect: (k) => setSp(k === 'works' ? {} : { tab: k }, { replace: true }),
    panel: 'single',
    idBase: 'person',
  });

  const works = s.works.filter((w) => w.authorId === id && canSee(s, w)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ideas = s.ideas.filter((i) => i.authorId === id && canSee(s, i)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!user && !works.length && !ideas.length) return <NotFoundPage />;

  const liked = mine ? s.ideas.filter((i) => i.empathizers.includes(id) && canSee(s, i)) : [];
  const building = mine ? s.ideas.filter((i) => i.builders.includes(id) && canSee(s, i)) : [];
  // 랭킹에 들어가는 내 작업물만 별점을 더한다(외부 스킬 소개는 원작자가 따로 있다)
  const own = works.filter((w) => w.origin !== 'external');
  const starSum = own.reduce((n, w) => n + w.ratingSum, 0);
  const starCount = own.reduce((n, w) => n + w.ratingCount, 0);
  const pinned = works.find((w) => w.id === s.pins[id]);

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'works', label: '작업물', count: works.length },
    { key: 'ideas', label: '아이디어', count: ideas.length },
    ...(mine
      ? [
          { key: 'liked' as const, label: '공감한 아이디어', count: liked.length },
          { key: 'building' as const, label: '만들기로 한 아이디어', count: building.length },
        ]
      : []),
  ];
  const name = user?.name ?? '알 수 없음';

  return (
    <div className="person-page">
      <Breadcrumb items={[{ label: '홈', to: '/' }, { label: mine ? '내 페이지' : `${name} 님` }]} />
      <header className="person-head">
        <span className="person-avatar" aria-hidden="true">
          {name.slice(0, 1)}
        </span>
        <div className="person-id">
          <h1>
            {name}
            {mine && <span className="type-tag person-me">나</span>}
          </h1>
          {user?.team && <p className="muted">{user.team}</p>}
        </div>
        <dl className="person-stats">
          <div>
            <dt>작업물</dt>
            <dd>{fmtNum(works.length)}</dd>
          </div>
          <div>
            <dt>아이디어</dt>
            <dd>{fmtNum(ideas.length)}</dd>
          </div>
          <div>
            <dt>받은 별점</dt>
            <dd>
              {fmtNum(starSum)}
              <span className="muted"> ({fmtNum(starCount)}명)</span>
            </dd>
          </div>
        </dl>
      </header>

      {(pinned || (mine && works.length > 0)) && (
        <section className="person-pin" aria-labelledby="pin-title">
          <div className="person-pin-head">
            <h2 id="pin-title">
              <IconPin size={18} /> 대표 작업물
            </h2>
            {mine && (
              <label className="field-inline">
                <span className="sr-only">대표 작업물 고르기</span>
                <select className="input" value={pinned?.id ?? ''} onChange={(e) => pinWork(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">고정하지 않음</option>
                  {works.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {pinned ? (
            <div className="work-grid person-pin-card">
              <WorkCard work={pinned} />
            </div>
          ) : (
            <p className="muted">작업물 하나를 골라 이 페이지 맨 위에 보여 줄 수 있어요.</p>
          )}
        </section>
      )}

      <div className="tabs" role="tablist" aria-label={`${name} 님의 글`}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            {...tabProps(t.key)}
            className={'tab' + (tab === t.key ? ' active' : '')}
            onClick={() => setSp(t.key === 'works' ? {} : { tab: t.key }, { replace: true })}
          >
            {t.label}
            <span className="count">{t.count}</span>
          </button>
        ))}
      </div>

      <div {...panelProps()}>
        {tab === 'works' &&
          (works.length ? (
            <div className="work-grid">
              {works.map((w) => (
                <WorkCard key={w.id} work={w} />
              ))}
            </div>
          ) : (
            <Empty>
              아직 올린 작업물이 없어요.
              {mine && (
                <>
                  <br />
                  <Link to="/new?tab=work" className="btn btn-primary" style={{ marginTop: 16 }}>
                    첫 작업물 올리기
                  </Link>
                </>
              )}
            </Empty>
          ))}
        {tab === 'ideas' && <IdeaList list={ideas} empty={mine ? '아직 올린 아이디어가 없어요.' : '올린 아이디어가 없어요.'} />}
        {tab === 'liked' && <IdeaList list={liked} empty="공감한 아이디어가 없어요." />}
        {tab === 'building' && <IdeaList list={building} empty='"만들어볼게요"를 누른 아이디어가 없어요.' />}
      </div>
    </div>
  );
}

function IdeaList({ list, empty }: { list: import('../data/types').Idea[]; empty: string }) {
  if (!list.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="idea-list">
      {list.map((i) => (
        <IdeaItem key={i.id} idea={i} />
      ))}
    </ul>
  );
}
