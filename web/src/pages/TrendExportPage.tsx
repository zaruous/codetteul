import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminTabs } from '../components/AdminTabs';
import { IconDownload } from '../components/Icons';
import { AI_BADGES, DIVISIONS, typeName, typesOf, useTypes } from '../data/categories';
import { publicWorks, type State, useAppState, userById } from '../data/store';
import type { Division } from '../data/types';
import { fmtNum } from '../lib/format';
import { addDays, dayKey, isCurrentPeriod, isPeriodKind, PERIODS, periodLabel, periodStart, todayDate, type PeriodKind } from '../lib/period';
import { avgRating, computeRanking, type RankRow, type Scope } from '../lib/ranking';
import { downloadXlsx, type Cell, type Sheet } from '../lib/xlsx';
import '../styles/trend-export.css';

/** 게시판에 보여 줄 지난 기간 수 */
const HISTORY: Record<PeriodKind, number> = { day: 30, week: 12, month: 12, year: 3 };
const TOP_OPTIONS = [10, 20, 50];

interface PeriodRow {
  key: string;
  anchor: Date;
  label: string;
  current: boolean;
  rows: RankRow[];
  views: number;
}

/** 지금 기간부터 거꾸로 n개 */
function recentPeriods(kind: PeriodKind, n: number): Date[] {
  const out: Date[] = [];
  let d = periodStart(kind, todayDate());
  for (let i = 0; i < n; i++) {
    out.push(d);
    d = periodStart(kind, addDays(d, -1));
  }
  return out;
}

function scopeLabel(scope: Scope) {
  if (scope === 'all') return '전체';
  if (scope === 'work' || scope === 'nonwork') return DIVISIONS[scope as Division];
  return typeName(scope.slice(5));
}

const deltaText = (r: RankRow) => (r.delta === null ? '신규' : r.delta > 0 ? `▲${r.delta}` : r.delta < 0 ? `▼${-r.delta}` : '-');

const HEAD: Cell[] = ['순위', '변동', '작업물 번호', '제목', '작성자', '팀', '구분', '대표 유형', 'AI 배지', '기간 조회', '기간 별점 수', '기간 별점 합', '전체 평균 별점', '점수', '주소'];

function rankCells(s: State, r: RankRow): Cell[] {
  const w = r.work;
  const u = userById(s, w.authorId);
  return [
    r.rank,
    deltaText(r),
    w.id,
    w.title,
    u.name,
    u.team,
    DIVISIONS[w.division],
    typeName(w.primaryType),
    AI_BADGES[w.aiBadge].label,
    r.views,
    r.ratingCount,
    r.ratingSum,
    w.ratingCount ? Math.round(avgRating(w) * 100) / 100 : null,
    r.score,
    `${window.location.origin}/works/${w.id}`,
  ];
}

const WIDTHS = [6, 7, 10, 56, 10, 16, 9, 16, 10, 10, 11, 11, 12, 8, 36];

export default function TrendExportPage() {
  useTypes();
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const kind: PeriodKind = isPeriodKind(sp.get('period')) ? (sp.get('period') as PeriodKind) : 'week';
  const scope: Scope = sp.get('scope') ?? 'all';
  const top = TOP_OPTIONS.includes(Number(sp.get('top'))) ? Number(sp.get('top')) : 10;
  // 고른 기간. 기간 종류·범위가 바뀌면 키가 달라져 이전 선택이 섞이지 않는다(연간 2026 과 월간 1월은 시작일이 같다)
  const [pickedRaw, setPicked] = useState<Set<string>>(new Set());
  const pk = (key: string) => `${kind}|${scope}|${key}`;
  const picked = { has: (key: string) => pickedRaw.has(pk(key)), size: [...pickedRaw].filter((k) => k.startsWith(`${kind}|${scope}|`)).length };

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(sp);
    if (v) next.set(k, v);
    else next.delete(k);
    setSp(next, { replace: true });
    setPicked(new Set());
  };

  const periods: PeriodRow[] = useMemo(
    () =>
      recentPeriods(kind, HISTORY[kind]).map((anchor) => {
        const rows = computeRanking(publicWorks(s), kind, anchor, scope);
        return {
          key: dayKey(anchor),
          anchor,
          label: periodLabel(kind, anchor),
          current: isCurrentPeriod(kind, anchor),
          rows,
          views: rows.reduce((n, r) => n + r.views, 0),
        };
      }),
    [s.works, kind, scope],
  );

  const kindLabel = PERIODS.find((p) => p.key === kind)!.label;
  const base = `코드뜰_인기트렌드_${kindLabel}_${scopeLabel(scope)}`;

  /** 요약 시트: 기간마다 한 줄 */
  const summarySheet = (list: PeriodRow[]): Sheet => ({
    name: '요약',
    rows: [
      ['기간', '기간 시작일', '범위', '순위에 든 작업물', '기간 조회 합', '1위', '1위 점수', '내려받은 시각'],
      ...list.map((p) => [
        p.label + (p.current ? ' (진행 중)' : ''),
        p.key,
        scopeLabel(scope),
        p.rows.length,
        p.views,
        p.rows[0]?.work.title ?? '',
        p.rows[0]?.score ?? null,
        new Date().toLocaleString('ko-KR'),
      ]),
    ],
    widths: [34, 12, 14, 16, 12, 56, 10, 22],
  });

  const exportOne = (p: PeriodRow) =>
    downloadXlsx(`${base}_${p.key}`, [summarySheet([p]), { name: `상위 ${top}`, rows: [HEAD, ...p.rows.slice(0, top).map((r) => rankCells(s, r))], widths: WIDTHS }]);

  /** 여러 기간: 요약 + 기간 열을 붙인 순위 한 시트 */
  const exportMany = (list: PeriodRow[]) => {
    if (!list.length) return;
    const rows: Cell[][] = [['기간', '기간 시작일', ...HEAD]];
    for (const p of list) for (const r of p.rows.slice(0, top)) rows.push([p.label, p.key, ...rankCells(s, r)]);
    const from = list[list.length - 1].key;
    const to = list[0].key;
    downloadXlsx(`${base}_${from === to ? from : `${from}~${to}`}`, [summarySheet(list), { name: `기간별 상위 ${top}`, rows, widths: [34, 12, ...WIDTHS] }]);
  };

  const allPicked = periods.length > 0 && periods.every((p) => picked.has(p.key));
  const toggle = (k: string) =>
    setPicked((cur) => {
      const n = new Set(cur);
      if (n.has(pk(k))) n.delete(pk(k));
      else n.add(pk(k));
      return n;
    });

  return (
    <section className="users-page trend-export">
      <AdminTabs />
      <div className="users-heading">
        <div>
          <small>관리자</small>
          <h1>인기 트렌드 내보내기</h1>
        </div>
      </div>
      <p className="category-help">
        일간·주간·월간·연간 인기 순위를 기간별로 모아 보고 엑셀(.xlsx)로 내려받아요. 순위 규칙은 트렌딩 화면과 같아요(점수 = 기간 조회 + 기간 별점 합 × 2, 외부 스킬
        소개는 빠져요). 진행 중인 기간은 내려받은 시점까지의 값이에요.
      </p>

      <div className="trend-export-bar">
        <div className="seg" role="group" aria-label="기간 종류">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" aria-pressed={kind === p.key} className={'chip' + (kind === p.key ? ' active' : '')} onClick={() => set('period', p.key === 'week' ? '' : p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        <label className="field-inline">
          <span>범위</span>
          <select className="input" value={scope} onChange={(e) => set('scope', e.target.value === 'all' ? '' : e.target.value)}>
            <option value="all">전체</option>
            {(Object.keys(DIVISIONS) as Division[]).map((d) => (
              <optgroup key={d} label={DIVISIONS[d]}>
                <option value={d}>{DIVISIONS[d]} 전체</option>
                {typesOf(d, true).map((t) => (
                  <option key={t.code} value={`type:${t.code}`}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field-inline">
          <span>기간마다</span>
          <select className="input" value={top} onChange={(e) => set('top', e.target.value === '10' ? '' : e.target.value)}>
            {TOP_OPTIONS.map((n) => (
              <option key={n} value={n}>
                상위 {n}개
              </option>
            ))}
          </select>
        </label>
        <div className="trend-export-actions">
          <button type="button" className="btn" disabled={!picked.size} onClick={() => exportMany(periods.filter((p) => picked.has(p.key)))}>
            <IconDownload size={18} /> 선택한 기간 받기{picked.size ? ` (${picked.size})` : ''}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => exportMany(periods)}>
            <IconDownload size={18} /> 최근 {HISTORY[kind]}개 기간 모두 받기
          </button>
        </div>
      </div>

      <div className="trend-board-wrap">
        <table className="trend-board">
          <caption className="sr-only">
            {kindLabel} 인기 트렌드, {scopeLabel(scope)}, 최근 {HISTORY[kind]}개 기간
          </caption>
          <thead>
            <tr>
              <th scope="col" className="tb-check">
                <input
                  type="checkbox"
                  aria-label="모든 기간 선택"
                  checked={allPicked}
                  onChange={() => setPicked(allPicked ? new Set() : new Set(periods.map((p) => pk(p.key))))}
                />
              </th>
              <th scope="col">기간</th>
              <th scope="col" className="num">
                작업물
              </th>
              <th scope="col" className="num">
                조회 합
              </th>
              <th scope="col">1위</th>
              <th scope="col" className="tb-action">
                <span className="sr-only">내려받기</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => {
              const first = p.rows[0];
              return (
                <tr key={pk(p.key)} className={picked.has(p.key) ? 'picked' : ''}>
                  <td className="tb-check">
                    <input type="checkbox" aria-label={`${p.label} 선택`} checked={picked.has(p.key)} onChange={() => toggle(p.key)} />
                  </td>
                  <th scope="row">
                    {p.label}
                    {p.current && <span className="type-tag tb-now">진행 중</span>}
                  </th>
                  <td className="num">{fmtNum(p.rows.length)}</td>
                  <td className="num">{fmtNum(p.views)}</td>
                  <td className="tb-first">
                    {first ? <Link to={`/works/${first.work.id}`}>{first.work.title}</Link> : <span className="muted">순위에 든 작업물이 없어요</span>}
                  </td>
                  <td className="tb-action">
                    <button type="button" className="btn btn-compact" disabled={!p.rows.length} onClick={() => exportOne(p)} aria-label={`${p.label} 엑셀로 받기`}>
                      <IconDownload size={16} /> 엑셀
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted trend-export-note">
        시안에서는 화면의 예시 데이터로 만들어요. 서버를 연결하면 DB 의 ranking 함수 결과로 같은 표를 만들어요.
      </p>
    </section>
  );
}
