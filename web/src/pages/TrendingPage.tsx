import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AiBadgeTag, Delta, Empty, RatingInline, TypeTags, ViewBar } from '../components/Bits';
import { IconChevronLeft, IconChevronRight } from '../components/Icons';
import { WorkThumb } from '../components/WorkThumb';
import { DIVISIONS, typeName, typesOf } from '../data/categories';
import { publicWorks, useAppState, userById } from '../data/store';
import { fmtNum, timeAgo } from '../lib/format';
import { useTabs } from '../lib/useTabs';
import { useTheme, type ThemeKey } from '../lib/theme';
import { PersonLink } from '../components/PersonLink';
import { WelcomeBanner } from '../components/WelcomeBanner';
import { FeaturedSection } from '../components/Featured';
import { Sparkline } from '../components/Sparkline';
import { sparkRanges, sparkValues } from '../lib/sparkline';
import '../styles/cards-extra.css';
import {
  addDays,
  dayKey,
  isCurrentPeriod,
  isPeriodKind,
  parseDay,
  periodEnd,
  periodInfo,
  periodLabel,
  periodStart,
  PERIODS,
  todayDate,
  type PeriodKind,
} from '../lib/period';
import { computeNew, computeRanking, computeRising, type RankRow } from '../lib/ranking';

const TOP_N = 10;

function scopeTitle(scope: string) {
  if (scope === 'work' || scope === 'nonwork') return DIVISIONS[scope];
  if (scope.startsWith('type:')) return typeName(scope.slice(5));
  return '';
}

export default function TrendingPage() {
  const theme = useTheme();
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const today = todayDate();

  const kind: PeriodKind = isPeriodKind(sp.get('period')) ? (sp.get('period') as PeriodKind) : 'week';
  const scope = sp.get('scope') ?? 'all';
  const parsed = parseDay(sp.get('date'));
  const anchor = parsed && parsed <= today ? parsed : today;
  const current = isCurrentPeriod(kind, anchor, today);
  const info = periodInfo(kind);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    setSp(next, { replace: true });
  };
  const setKind = (k: PeriodKind) => update({ period: k === 'week' ? null : k, date: null });
  const { tabProps, panelProps } = useTabs({
    keys: PERIODS.map((p) => p.key),
    selected: kind,
    onSelect: setKind,
    panel: 'single',
    idBase: 'period',
  });
  const goPrev = () => update({ date: dayKey(addDays(periodStart(kind, anchor), -1)) });
  const goNext = () => {
    const n = periodEnd(kind, anchor);
    update({ date: isCurrentPeriod(kind, n, today) ? null : dayKey(n) });
  };

  const rows = useMemo(() => computeRanking(publicWorks(s), kind, anchor, scope), [s.works, kind, anchor.getTime(), scope]);
  const rising = useMemo(() => (current ? computeRising(publicWorks(s), scope) : []), [s.works, scope, current]);
  const fresh = useMemo(() => (current ? computeNew(publicWorks(s), scope) : []), [s.works, scope, current]);

  const top = rows.slice(0, TOP_N);
  // 조회 흐름 작은 선 그래프: 보고 있는 기간까지 같은 종류 기간 N칸(lib/sparkline)
  const ranges = useMemo(() => sparkRanges(kind, anchor), [kind, anchor.getTime()]);
  const maxViews = Math.max(1, ...top.map((r) => r.views));
  const title = `${scopeTitle(scope) ? scopeTitle(scope) + ' ' : ''}${info.label} 트렌딩`;

  const rest = top.length > 3 && (
    <ol className="rank-list" start={4}>
      {top.slice(3).map((r) => (
        <RankItem key={r.work.id} row={r} theme={theme} max={maxViews} viewLabel={info.views} kind={kind} ranges={ranges} />
      ))}
    </ol>
  );
  /* 급상승·신규: 이번 기간일 때만 */
  const side = current && (
    <div className="split">
      <section className="panel" aria-labelledby="rising-h">
        <div className="panel-head">
          <h2 id="rising-h">급상승</h2>
          <span className="muted">오늘 조회수가 평소보다 많이 늘었어요</span>
        </div>
        {rising.length === 0 ? (
          <p className="muted panel-empty">지금은 급상승 작업물이 없어요.</p>
        ) : (
          <ol className="mini-list">
            {rising.map((r, i) => (
              <li key={r.work.id}>
                <span className="mini-rank">{i + 1}</span>
                <WorkThumb work={r.work} size={44} />
                <div className="mini-body">
                  <Link to={`/works/${r.work.id}`} className="mini-title">
                    {r.work.title}
                  </Link>
                  <div className="meta">
                    <span className="growth">평소보다 +{Math.round(r.growth * 100)}%</span>
                    <span>오늘 조회 {fmtNum(r.today)}</span>
                    <span>{typeName(r.work.primaryType)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel" aria-labelledby="new-h">
        <div className="panel-head">
          <h2 id="new-h">신규</h2>
          <span className="muted">최근 7일 안에 올라왔어요</span>
        </div>
        {fresh.length === 0 ? (
          <p className="muted panel-empty">최근 7일 안에 올라온 작업물이 없어요.</p>
        ) : (
          <ul className="mini-list">
            {fresh.map((w) => (
              <li key={w.id}>
                <span className="delta delta-new">신규</span>
                <WorkThumb work={w} size={44} />
                <div className="mini-body">
                  <Link to={`/works/${w.id}`} className="mini-title">
                    {w.title}
                  </Link>
                  <div className="meta">
                    <span>
                      <PersonLink id={w.authorId} />
                    </span>
                    <span>{timeAgo(w.createdAt)}</span>
                    <RatingInline work={w} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  return (
    <div>
      <WelcomeBanner />
      <div className="page-head page-head-row">
        <div>
          <h1>{title}</h1>
          <p className="muted">
            기간 조회수와 그 기간에 받은 별점으로 매긴 순위예요. 순위 변동은 {info.prev} 비교했어요.
          </p>
        </div>
        <label className="field-inline">
          <span>범위</span>
          <select className="input" value={scope} onChange={(e) => update({ scope: e.target.value === 'all' ? null : e.target.value })} aria-describedby="rank-basis">
            <option value="all">전체</option>
            {(['work', 'nonwork'] as const).map((d) => (
              <optgroup key={d} label={DIVISIONS[d]}>
                <option value={d}>{DIVISIONS[d]} 전체</option>
                {typesOf(d).map((t) => (
                  <option key={t.code} value={`type:${t.code}`}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <small id="rank-basis" className="muted">
            유형은 대표 유형 기준
          </small>
        </label>
      </div>

      <div className="period-bar">
        <div className="seg period-tabs" role="tablist" aria-label="랭킹 기간">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" {...tabProps(p.key)} className={'chip' + (kind === p.key ? ' active' : '')} onClick={() => setKind(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="period-nav">
          <button className="icon-btn bordered" onClick={goPrev} aria-label={`이전 ${info.label} 랭킹`}>
            <IconChevronLeft size={20} />
          </button>
          <span className="period-label" aria-live="polite">
            {periodLabel(kind, anchor)}
            {current && <span className="period-now">{info.current}</span>}
          </span>
          <button className="icon-btn bordered" onClick={goNext} disabled={current} aria-label={`다음 ${info.label} 랭킹`}>
            <IconChevronRight size={20} />
          </button>
          {!current && (
            <button className="btn btn-ghost" onClick={() => update({ date: null })}>
              {info.current}로
            </button>
          )}
        </div>
      </div>

      <div {...panelProps()}>
        {!current && <p className="period-past-note">지난 기간이라 기간이 끝난 시점의 순위예요.</p>}

        {top.length === 0 ? (
          <Empty>이 기간에는 조회나 별점을 받은 작업물이 없어요.</Empty>
        ) : (
          <ol className="top3">
            {top.slice(0, 3).map((r) => (
              <TopCard key={r.work.id} row={r} theme={theme} max={maxViews} viewLabel={info.views} kind={kind} ranges={ranges} />
            ))}
          </ol>
        )}

        {/* 벤토: 4~10위 옆에 급상승·신규를 나란히 둔다. 다른 테마는 순위 아래에 따로 둔다 */}
        {theme === 'bento' ? (
          <div className={'trend-lower' + (current ? ' has-side' : '')}>
            {rest}
            {side}
          </div>
        ) : (
          rest
        )}
      </div>

      {current && <FeaturedSection />}

      {theme !== 'bento' && side}
    </div>
  );
}

interface RowProps {
  row: RankRow;
  theme: ThemeKey;
  max: number;
  viewLabel: string;
  kind: PeriodKind;
  ranges: [string, string][];
}

/** 다크 콘솔은 순위를 두 자리(01)로 적는다. 읽어 주는 말은 그대로 "n위" */
const rankText = (rank: number, theme: ThemeKey) => (theme === 'dark' ? String(rank).padStart(2, '0') : rank);

/**
 * 1~3위 카드. 내용은 같고 놓는 순서만 테마마다 다르다.
 * - 밝은 뜰·다크 콘솔: 순위 줄 끝에 작은 썸네일
 * - 에디토리얼: 큰 그림(.top-figure) + 글(.top-copy)
 * - 벤토: 순위 줄, 글(.top-text), 그림(.top-media), 조회 막대
 */
function TopCard({ row, theme, max, viewLabel, kind, ranges }: RowProps) {
  const s = useAppState();
  const w = row.work;
  const banner = theme === 'editorial' || theme === 'bento';
  const rankRow = (
    <div className="top-rank-row">
      <span className="rank-num" aria-label={`${row.rank}위`}>
        {rankText(row.rank, theme)}
      </span>
      <Delta delta={row.delta} />
      <Sparkline values={sparkValues(w, ranges)} kind={kind} />
      {!banner && <WorkThumb work={w} size={56} />}
    </div>
  );
  const text = (
    <>
      <h3 className="top-title">{w.title}</h3>
      <div className="tags">
        <AiBadgeTag badge={w.aiBadge} external={w.origin === 'external'} />
        <TypeTags work={w} />
      </div>
      <div className="meta">
        <span>{userById(s, w.authorId).name}</span>
        <RatingInline work={w} />
      </div>
    </>
  );
  const bar = <ViewBar value={row.views} max={max} label={viewLabel} />;
  return (
    <li className={`top-card top-${row.rank}`}>
      <Link to={`/works/${w.id}`} className="top-link">
        {theme === 'editorial' ? (
          <>
            <div className="top-figure">
              <WorkThumb work={w} variant="banner" />
            </div>
            <div className="top-copy">
              {rankRow}
              {text}
              {bar}
            </div>
          </>
        ) : theme === 'bento' ? (
          <>
            {rankRow}
            <div className="top-text">{text}</div>
            <div className="top-media">
              <WorkThumb work={w} variant="banner" />
            </div>
            {bar}
          </>
        ) : (
          <>
            {rankRow}
            {text}
            {bar}
          </>
        )}
      </Link>
    </li>
  );
}

function RankItem({ row, theme, max, viewLabel, kind, ranges }: RowProps) {
  const s = useAppState();
  const w = row.work;
  return (
    <li className="rank-item">
      <Link to={`/works/${w.id}`} className="rank-link">
        <span className="rank-num-sm" aria-label={`${row.rank}위`}>
          {rankText(row.rank, theme)}
        </span>
        <span className="rank-delta">
          <Delta delta={row.delta} />
        </span>
        <div className="rank-main with-thumb">
          <WorkThumb work={w} size={48} />
          <div className="rank-text">
            <span className="rank-title">{w.title}</span>
            <div className="meta">
              <AiBadgeTag badge={w.aiBadge} external={w.origin === 'external'} />
              <span>{typeName(w.primaryType)}</span>
              <span>{userById(s, w.authorId).name}</span>
              <RatingInline work={w} />
            </div>
          </div>
        </div>
        <div className="rank-views with-spark">
          <Sparkline values={sparkValues(w, ranges)} kind={kind} />
          <ViewBar value={row.views} max={max} label={viewLabel} />
        </div>
      </Link>
    </li>
  );
}
