import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Header } from './components/Header';
import { MenuBar } from './components/MenuBar';
import { useAppState } from './data/store';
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
  return (
    <BrowserRouter>
      <ScrollToTop />
      <a href="#main" className="skip-link">
        본문으로 건너뛰기
      </a>
      <Header />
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
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <div className="wrap">코드뜰 · AI와 함께 만든 작업물을 나누는 곳 · 시안(더미 데이터)</div>
      </footer>
      <Toast />
    </BrowserRouter>
  );
}
