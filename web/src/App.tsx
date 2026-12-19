import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ProfileDialog from './components/ProfileDialog';
import { Header } from './components/Header';
import { MenuBar } from './components/MenuBar';
import SignupPage from './pages/SignupPage';
import LoginPage from './pages/LoginPage';
import UsersPage from './pages/UsersPage';
import CategoriesPage from './pages/CategoriesPage';
import SearchPage from './pages/SearchPage';
import { loadTypes, useTypes } from './data/categories';
import { api, type Account } from './lib/api';
import { useAppState, setIdentity, showToast } from './data/store';
import ComposePage from './pages/ComposePage';
import IdeaDetailPage from './pages/IdeaDetailPage';
import IdeaListPage from './pages/IdeaListPage';
import NotFoundPage from './pages/NotFoundPage';
import TrendingPage from './pages/TrendingPage';
import WorkDetailPage from './pages/WorkDetailPage';
import WorkListPage from './pages/WorkListPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Toast() {
  const { toast } = useAppState();
  return (
    <div className="toast-region" aria-live="polite">
      {toast && (
        <div className="toast" key={toast.id}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return <BrowserRouter><Session /></BrowserRouter>;
}

function Session() {
  const location = useLocation();
  const [me, setMe] = useState<Account | null>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const types = useTypes();
  const [typesFailed, setTypesFailed] = useState(false);

  function identify(account: Account | null) {
    if (account?.id !== me?.id) setSettingsOpen(false);
    setIdentity(account);
    setMe(account);
  }

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        const user = await api<Account>('/me');
        if (!cancelled) identify(user);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof Error && e.name === '401') identify(null);
        else if (me === undefined) setFailed(true);
      }
    }
    if (me === undefined) void refresh();
    if (!me) return () => { cancelled = true; };
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [me]);

  // 로그인하면 분류를 받는다. 메뉴·올리기·랭킹이 모두 분류를 쓰므로 받기 전에는 화면을 그리지 않는다.
  useEffect(() => {
    if (!me) return;
    setTypesFailed(false);
    loadTypes().catch(() => setTypesFailed(true));
  }, [me?.id]);

  async function logout() {
    try {
      await api('/logout', 'POST', {});
      identify(null);
    } catch {
      showToast('로그아웃하지 못했어요. 다시 시도해 주세요.');
    }
  }

  if (me === undefined) return <main className="login-shell">{failed ?
    <div>서버에 연결할 수 없어요. <button className="btn" onClick={() => window.location.reload()}>다시 시도</button></div>
    : '로그인 확인 중…'}</main>;
  if (!me && location.pathname === '/signup') return <SignupPage />;
  if (!me) return location.pathname === '/login' ? <LoginPage onLogin={identify} /> :
    <Navigate replace to="/login" state={{ from: location.pathname + location.search + location.hash }} />;
  if (location.pathname === '/login' || location.pathname === '/signup') {
    const from = location.state?.from;
    return <Navigate replace to={typeof from === 'string' && /^\/(?![\/\\])/.test(from) ? from : '/'} />;
  }

  if (!types.length) return <main className="login-shell">{typesFailed ?
    <div>분류를 불러오지 못했어요. <button className="btn" onClick={() => { setTypesFailed(false); loadTypes().catch(() => setTypesFailed(true)); }}>다시 시도</button></div>
    : '불러오는 중…'}</main>;

  return (
    <div key={me.id}>
      <ScrollToTop />
      <a href="#main" className="skip-link">
        본문으로 건너뛰기
      </a>
      <Header admin={me.admin} logout={logout} openSettings={() => setSettingsOpen(true)} />
      {settingsOpen && <ProfileDialog me={me} close={() => setSettingsOpen(false)} saved={identify} />}
      <MenuBar />
      <main id="main" className="wrap main">
        <Routes>
          <Route path="/" element={<TrendingPage />} />
          <Route path="/work" element={<WorkListPage key="work" division="work" />} />
          <Route path="/work/:type" element={<WorkListPage key="work" division="work" />} />
          <Route path="/nonwork" element={<WorkListPage key="nonwork" division="nonwork" />} />
          <Route path="/nonwork/:type" element={<WorkListPage key="nonwork" division="nonwork" />} />
          <Route path="/works/:id" element={<WorkDetailPage />} />
          <Route path="/ideas" element={<IdeaListPage />} />
          <Route path="/ideas/:id" element={<IdeaDetailPage />} />
          <Route path="/new" element={<ComposePage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/admin" element={<Navigate replace to={me.admin ? '/admin/users' : '/'} />} />
          <Route path="/admin/users" element={me.admin ? <UsersPage me={me} openSettings={() => setSettingsOpen(true)} /> : <Navigate replace to="/" />} />
          <Route path="/admin/categories" element={me.admin ? <CategoriesPage /> : <Navigate replace to="/" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="wrap">코드뜰 · AI와 함께 만든 작업물을 나누는 곳 · 시안(더미 데이터)</div>
      </footer>
      <Toast />
    </div>
  );
}
