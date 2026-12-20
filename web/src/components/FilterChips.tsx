import { useId, useRef, useState, type ReactNode } from 'react';
import { DIVISIONS, typeName } from '../data/categories';
import { fmtNum } from '../lib/format';
import { activeFilterCount, aiFacetLabel, type FacetOption, type WorkFacets, type WorkFilter } from '../lib/search';

/*
 * 검색 결과 필터 칩.
 * - 한 묶음에서 하나만 고르는 칩(구분·유형·AI)은 aria-pressed 토글 버튼이다. 고른 칩을 다시 누르면 '전체'로 돌아간다.
 * - 760px 이하에서는 "필터 (n)" 버튼 하나로 접고, 누르면 칩 판이 열린다(search.css).
 */

interface ChipGroupProps<V extends string> {
  label: string;
  allCount: number;
  options: FacetOption<V>[];
  value?: V;
  name: (v: V) => string;
  onChange: (v?: V) => void;
}

function ChipGroup<V extends string>({ label, allCount, options, value, name, onChange }: ChipGroupProps<V>) {
  const id = useId();
  return (
    <div className="filter-group" role="group" aria-labelledby={id}>
      <span className="filter-label" id={id}>{label}</span>
      <div className="filter-chips">
        <Chip pressed={!value} count={allCount} onClick={() => onChange(undefined)}>전체</Chip>
        {options.map((o) => (
          <Chip key={o.value} pressed={value === o.value} count={o.count} onClick={() => onChange(value === o.value ? undefined : o.value)}>
            {name(o.value)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({ pressed, count, onClick, children }: { pressed: boolean; count: number; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={'chip filter-chip' + (pressed ? ' active' : '') + (count === 0 && !pressed ? ' zero' : '')}
      aria-pressed={pressed} onClick={onClick}>
      {children}
      <span className="chip-count"><span className="sr-only">, </span>{fmtNum(count)}<span className="sr-only">건</span></span>
    </button>
  );
}

interface Props {
  filter: WorkFilter;
  facets: WorkFacets;
  /** 필터를 건 뒤의 작업물 수 */
  shown: number;
  /** 필터를 걸기 전 검색 결과 수 */
  total: number;
  onChange: (f: WorkFilter) => void;
}

export function WorkFilters({ filter, facets, shown, total, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const countRef = useRef<HTMLParagraphElement>(null);
  const panelId = useId();
  const n = activeFilterCount(filter);
  const set = (patch: Partial<WorkFilter>) => onChange({ ...filter, ...patch });

  function clear() {
    onChange({});
    // 지우기 버튼이 사라지므로 포커스를 결과 수로 옮긴다.
    countRef.current?.focus();
  }

  return (
    <section className="search-filters" aria-label="검색 결과 필터">
      <div className="filter-bar">
        <p className="filter-result" ref={countRef} tabIndex={-1}>
          작업물 <strong>{fmtNum(shown)}건</strong>
          {n > 0 && <span className="muted"> / 전체 {fmtNum(total)}건</span>}
        </p>
        <button type="button" className={'btn filter-toggle' + (n ? ' has-filter' : '')} aria-expanded={open} aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}>
          필터 ({n})
        </button>
        {n > 0 && (
          <button type="button" className="btn btn-ghost filter-clear" onClick={clear}>필터 지우기</button>
        )}
      </div>
      <div id={panelId} className={'filter-panel' + (open ? ' open' : '')}>
        <ChipGroup label="구분" allCount={facets.all.div} options={facets.div} value={filter.div}
          name={(v) => DIVISIONS[v]} onChange={(div) => set({ div })} />
        {facets.type.length > 0 && (
          <ChipGroup label="대표 유형" allCount={facets.all.type} options={facets.type} value={filter.type}
            name={typeName} onChange={(type) => set({ type })} />
        )}
        {facets.ai.length > 0 && (
          <ChipGroup label="AI 배지" allCount={facets.all.ai} options={facets.ai} value={filter.ai}
            name={aiFacetLabel} onChange={(ai) => set({ ai })} />
        )}
        <div className="filter-group" role="group" aria-labelledby={panelId + '-skill'}>
          <span className="filter-label" id={panelId + '-skill'}>스킬</span>
          <div className="filter-chips">
            <Chip pressed={!!filter.skill} count={facets.skill} onClick={() => set({ skill: !filter.skill || undefined })}>스킬만</Chip>
          </div>
        </div>
      </div>
    </section>
  );
}
