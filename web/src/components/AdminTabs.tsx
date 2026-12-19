import { NavLink } from 'react-router-dom';

/** 관리자 화면 사이 이동 */
export function AdminTabs() {
  return (
    <nav className="tabs admin-tabs" aria-label="관리자 메뉴">
      <NavLink to="/admin/users" className={({ isActive }) => 'tab' + (isActive ? ' active' : '')}>사용자 관리</NavLink>
      <NavLink to="/admin/categories" className={({ isActive }) => 'tab' + (isActive ? ' active' : '')}>분류 관리</NavLink>
    </nav>
  );
}
