import '../styles/cards-extra.css';

/** 화면 읽기 프로그램에는 "불러오는 중"만 알리고, 회색 틀은 숨긴다. */
function BusyText({ label }: { label: string }) {
  return (
    <span className="sr-only" role="status">
      {label}
    </span>
  );
}

function SkeletonCard() {
  return (
    <div className="skel-card" aria-hidden="true">
      <div className="skel skel-thumb" />
      <div className="skel-card-body">
        <div className="skel skel-line" style={{ width: '38%' }} />
        <div className="skel skel-line skel-title" style={{ width: '86%' }} />
        <div className="skel skel-line" style={{ width: '54%' }} />
      </div>
    </div>
  );
}

/** 작업물 카드 모양의 자리 표시. 목록이 불러와지기 전에 보여 준다. */
export function SkeletonCards({ count = 6, label = '불러오는 중' }: { count?: number; label?: string }) {
  return (
    <div className="skel-wrap" aria-busy="true">
      <BusyText label={label} />
      <div className="work-grid">
        {Array.from({ length: count }, (_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    </div>
  );
}

/** 목록 행 모양의 자리 표시. */
export function SkeletonRows({ count = 5, label = '불러오는 중' }: { count?: number; label?: string }) {
  return (
    <div className="skel-wrap" aria-busy="true">
      <BusyText label={label} />
      <ul className="skel-rows" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>
            <div className="skel skel-square" />
            <div className="skel-rows-body">
              <div className="skel skel-line skel-title" style={{ width: `${70 - (i % 3) * 12}%` }} />
              <div className="skel skel-line" style={{ width: '40%' }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 앱 첫 화면(분류 불러오는 중)에 쓰는 전체 자리 표시. */
export function SkeletonPage() {
  return (
    <main className="skel-page">
      <div className="skel-page-head" aria-hidden="true">
        <div className="skel skel-line skel-h1" />
        <div className="skel skel-line" style={{ width: '46%' }} />
      </div>
      <SkeletonCards count={6} label="코드뜰을 불러오는 중" />
    </main>
  );
}
