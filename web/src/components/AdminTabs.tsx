import { NavLink } from 'react-router-dom';
import { reviewCount, useAppState } from '../data/store';

const cls = ({ isActive }: { isActive: boolean }) => 'tab' + (isActive ? ' active' : '');

/** 관리자 화면 사이 이동 */
export function AdminTabs() {
  const s = useAppState();
  const waiting = reviewCount(s);
  return (
    <nav className="tabs admin-tabs" aria-label="관리자 메뉴">
      <NavLink to="/admin/users" className={cls}>사용자 관리</NavLink>
      <NavLink to="/admin/categories" className={cls}>분류 관리</NavLink>
      <NavLink to="/admin/posts" className={cls}>
        게시물 관리
        {waiting > 0 && <span className="count" aria-label={`재검토 요청 ${waiting}건`}>{waiting}</span>}
      </NavLink>
      <NavLink to="/admin/trends" className={cls}>인기 트렌드 내보내기</NavLink>
      <NavLink to="/admin/github" className={cls}>GitHub 트렌딩</NavLink>
    </nav>
  );
}
