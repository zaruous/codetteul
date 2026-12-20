import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Breadcrumb, Empty } from '../components/Bits';
import { IconSearch } from '../components/Icons';
import { WorkFilters } from '../components/FilterChips';
import { WorkCard } from '../components/WorkCard';
import { useTypes } from '../data/categories';
import { useAppState } from '../data/store';
import { fmtNum } from '../lib/format';
import { useTabs } from '../lib/useTabs';
import {
  activeFilterCount, carryFilter, filterWorks, MAX_QUERY, readFilter, searchIdeas, searchWorks, terms, workFacets, writeFilter,
  type WorkFilter,
} from '../lib/search';
import { IdeaItem } from './IdeaListPage';
import '../styles/search.css';

type Tab = 'work' | 'idea';
const TAB_KEYS: Tab[] = ['work', 'idea'];

export default function SearchPage() {
  const s = useAppState();
  useTypes(); // 유형 이름(칩)이 늦게 와도 다시 그린다
  const [sp, setSp] = useSearchParams();
  const q = sp.get('q') ?? '';
  const [text, setText] = useState(q);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setText(q), [q]);
  // 검색어 없이 들어오면(모바일 돋보기 버튼) 바로 입력할 수 있게
  useEffect(() => { if (!q) input.current?.focus(); }, [q]);

  const words = useMemo(() => terms(q), [q]);
  const allWorks = useMemo(() => searchWorks(s, words), [s, words]);
  const ideas = useMemo(() => searchIdeas(s, words), [s, words]);
  const filter = useMemo(() => readFilter(sp), [sp]);
  const works = useMemo(() => filterWorks(allWorks, filter), [allWorks, filter]);
  const facets = useMemo(() => workFacets(allWorks, filter), [allWorks, filter]);
  const nFilters = activeFilterCount(filter);
  // 탭을 고르지 않았으면 결과가 있는 쪽을 먼저 보여 준다(필터 때문에 비었을 때는 작업물 탭에 남아 필터를 풀 수 있게).
  const tab: Tab = sp.get('tab') === 'idea' || (sp.get('tab') !== 'work' && !allWorks.length && ideas.length > 0) ? 'idea' : 'work';

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = text.trim();
    if (!v) return setSp({});
    // 새 검색어에서도 뜻이 있는 필터만 이어 간다.
    const kept = carryFilter(filter, searchWorks(s, terms(v)));
    setSp(writeFilter(new URLSearchParams({ q: v }), kept));
  }
  // 필터는 기록에 쌓아 뒤로 가기로 되돌릴 수 있게 한다.
  function applyFilter(f: WorkFilter) {
    setSp(writeFilter(sp, f));
  }
  function pick(t: Tab) {
    const next = new URLSearchParams(sp);
    next.set('tab', t);
    setSp(next, { replace: true });
  }
  const { tabProps, panelProps } = useTabs({ keys: TAB_KEYS, selected: tab, onSelect: pick, panel: 'single', idBase: 'search' });

  return (
    <div className="search-page">
      <Breadcrumb items={[{ label: '홈', to: '/' }, { label: '검색' }]} />
      <div className="page-head">
        <h1>{q ? <>‘{q}’ 검색 결과</> : '검색'}</h1>
        <p className="muted">제목, 본문, 유형, AI 도구, 작성자로 찾아요. 여러 단어를 띄어 쓰면 모두 들어 있는 글만 보여요.</p>
      </div>
      <form className="search-form" role="search" onSubmit={submit}>
        <label htmlFor="search-page-q" className="sr-only">검색어</label>
        <span className="search-icon" aria-hidden="true"><IconSearch size={20} /></span>
        <input id="search-page-q" ref={input} type="search" className="input" maxLength={MAX_QUERY} value={text}
          onChange={(e) => setText(e.target.value)} placeholder="예: 배포 자동화, Claude, 데이터" enterKeyHint="search" />
        <button className="btn btn-primary">검색</button>
      </form>

      {words.length > 0 && (
        <>
          <div className="tabs" role="tablist" aria-label="검색 결과 종류">
            <button type="button" {...tabProps('work')} className={'tab' + (tab === 'work' ? ' active' : '')} onClick={() => pick('work')}>
              작업물 <span className="tab-count">{fmtNum(works.length)}</span>
            </button>
            <button type="button" {...tabProps('idea')} className={'tab' + (tab === 'idea' ? ' active' : '')} onClick={() => pick('idea')}>
              아이디어 <span className="tab-count">{fmtNum(ideas.length)}</span>
            </button>
          </div>
          <p className="sr-only" aria-live="polite">
            작업물 {works.length}건{nFilters > 0 && ` (필터 ${nFilters}개 적용, 전체 ${allWorks.length}건)`}, 아이디어 {ideas.length}건을 찾았어요.
          </p>

          <div {...panelProps()}>
            {tab === 'work' && allWorks.length > 0 && (
              <WorkFilters filter={filter} facets={facets} shown={works.length} total={allWorks.length} onChange={applyFilter} />
            )}
            {tab === 'work' ? (
              works.length ? (
                <div className="work-grid">{works.map((w) => <WorkCard key={w.id} work={w} />)}</div>
              ) : allWorks.length ? (
                <Empty>
                  고른 조건에 맞는 작업물이 없어요. 필터를 줄여 보세요.
                  <br />
                  <button type="button" className="btn" style={{ marginTop: 16 }} onClick={() => applyFilter({})}>필터 지우기</button>
                </Empty>
              ) : (
                <Empty>
                  ‘{q}’이(가) 들어간 작업물이 없어요. 단어를 줄이거나 다른 말로 찾아보세요.
                  <br />
                  <Link to="/new?tab=work" className="btn btn-primary" style={{ marginTop: 16 }}>작업물 올리기</Link>
                </Empty>
              )
            ) : ideas.length ? (
              <ul className="idea-list">{ideas.map((i) => <IdeaItem key={i.id} idea={i} />)}</ul>
            ) : (
              <Empty>
                ‘{q}’이(가) 들어간 아이디어가 없어요. 있으면 좋겠다면 직접 제안해 보세요.
                <br />
                <Link to="/new?tab=idea" className="btn btn-primary" style={{ marginTop: 16 }}>아이디어 올리기</Link>
              </Empty>
            )}
          </div>
        </>
      )}
    </div>
  );
}
