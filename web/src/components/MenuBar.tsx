import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { typesOf } from '../data/categories';
import { useAppState } from '../data/store';
import { useSettings } from '../lib/settings';

type L1 = 'trending' | 'work' | 'nonwork' | 'ideas' | 'github';

const L1_ITEMS: { key: L1; label: string; to: string }[] = [
  { key: 'trending', label: '트렌딩', to: '/' },
  { key: 'work', label: '업무용', to: '/work' },
  { key: 'nonwork', label: '비업무용', to: '/nonwork' },
  { key: 'ideas', label: '아이디어', to: '/ideas' },
  // 서버 설정 github_trending.enabled 가 켜져 있을 때만 보인다
  { key: 'github', label: 'GitHub', to: '/github' },
];

/** 아이디어 2단계: '찾아요'는 글 종류(kind=request), 나머지는 상태 */
const IDEA_STATUS = [
  { key: '', label: '전체' },
  { key: 'request', label: '찾아요' },
  { key: 'open', label: '모집 중' },
  { key: 'in_progress', label: '진행 중' },
  { key: 'done', label: '완성' },
];

export function MenuBar() {
  const { pathname } = useLocation();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const s = useAppState();
  const { githubTrending } = useSettings();

  const seg = pathname.split('/').filter(Boolean);
  let l1: L1 | null = null;
  let l2: string | null = null;
  if (seg.length === 0) l1 = 'trending';
  else if (seg[0] === 'work' || seg[0] === 'nonwork') {
    l1 = seg[0];
    l2 = seg[1] ?? '';
  } else if (seg[0] === 'works' && seg[1]) {
    const w = s.works.find((x) => x.id === Number(seg[1]));
    if (w) {
      l1 = w.division;
      l2 = w.primaryType;
    }
  } else if (seg[0] === 'github') {
    l1 = 'github';
  } else if (seg[0] === 'ideas') {
    l1 = 'ideas';
    l2 = seg[1] ? null : sp.get('kind') === 'request' ? 'request' : (sp.get('status') ?? '');
  }

  let sub: { key: string; label: string; to: string }[] = [];
  if (l1 === 'work' || l1 === 'nonwork') {
    sub = [{ key: '', label: '전체', to: `/${l1}` }, ...typesOf(l1).map((t) => ({ key: t.code, label: t.name, to: `/${l1}/${t.code}` }))];
  } else if (l1 === 'ideas') {
    const sort = sp.get('sort');
    sub = IDEA_STATUS.map((x) => {
      const q = new URLSearchParams();
      if (x.key === 'request') q.set('kind', 'request');
      else if (x.key) q.set('status', x.key);
      if (sort) q.set('sort', sort);
      if (sp.get('view') === 'board') q.set('view', 'board');
      const qs = q.toString();
      return { key: x.key, label: x.label, to: `/ideas${qs ? `?${qs}` : ''}` };
    });
  }

  return (
    <nav className="menubar" aria-label="주 메뉴">
      <div className="wrap">
        <ul className="menu-l1">
          {L1_ITEMS.filter((it) => it.key !== 'github' || githubTrending || l1 === 'github').map((it) => (
            <li key={it.key}>
              <Link to={it.to} className={l1 === it.key ? 'active' : ''} aria-current={l1 === it.key ? 'page' : undefined}>
                {it.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {sub.length > 0 && (
        <div className="menu-l2-row">
          <div className="wrap">
            <ul className="menu-l2">
              {sub.map((it) => (
                <li key={it.key}>
                  <Link to={it.to} className={'chip' + (l2 === it.key ? ' active' : '')} aria-current={l2 === it.key ? 'page' : undefined}>
                    {it.label}
                  </Link>
                </li>
              ))}
            </ul>
            {/* 좁은 화면: 칩 대신 선택 상자(가로 스크롤 없음) */}
            <label className="menu-l2-select">
              <span className="sr-only">세부 메뉴</span>
              <select className="input" value={l2 ?? ''} onChange={(e) => nav(sub.find((x) => x.key === e.target.value)?.to ?? '/')}>
                {l2 === null && <option value="">선택</option>}
                {sub.map((it) => (
                  <option key={it.key} value={it.key}>
                    {it.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
    </nav>
  );
}
