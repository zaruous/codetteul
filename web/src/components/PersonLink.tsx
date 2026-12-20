import { Link } from 'react-router-dom';
import { useAppState, userById } from '../data/store';
import '../styles/people.css';

export const personPath = (id: string) => `/people/${encodeURIComponent(id)}`;

/**
 * 사람 이름 → 사람 페이지 링크.
 * 카드 전체가 링크인 곳(작업물 카드, 트렌딩 순위)에는 쓰지 않는다: 링크 안에 링크를 넣을 수 없다.
 */
export function PersonLink({ id, team = false, strong = false }: { id: string; team?: boolean; strong?: boolean }) {
  const s = useAppState();
  const u = userById(s, id);
  const name = strong ? <strong>{u.name}</strong> : u.name;
  return (
    <>
      <Link to={personPath(id)} className="person-link">
        {name}
      </Link>
      {team && u.team && <span className="muted"> {u.team}</span>}
    </>
  );
}
