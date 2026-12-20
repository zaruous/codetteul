import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { markAllNoticesRead, markNoticeRead, noticesFor, unreadCount, useAppState } from '../data/store';
import { timeAgo } from '../lib/format';
import { noticeView } from '../lib/notice';
import { IconBell } from './Icons';
import '../styles/notices.css';

/** 상단 바 알림 종: 안 읽은 수 + 최근 10개 */
export function NoticeBell() {
  const s = useAppState();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const list = noticesFor(s).slice(0, 10);
  const unread = unreadCount(s);

  const close = useCallback((focusButton: boolean) => {
    setOpen(false);
    if (focusButton) btnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close(true);
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('mousedown', h);
      document.removeEventListener('keydown', k);
    };
  }, [open, close]);

  const label = unread ? `알림, 안 읽은 알림 ${unread}개` : '알림';

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        ref={btnRef}
        type="button"
        className="icon-btn bell-btn"
        aria-label={label}
        aria-expanded={open}
        aria-controls="notice-panel"
        onClick={() => setOpen((o) => !o)}
      >
        <IconBell size={20} />
        {unread > 0 && (
          <span className="bell-count" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="dropdown notice-panel" id="notice-panel" role="region" aria-label="최근 알림">
          <div className="notice-panel-head">
            <strong>알림</strong>
            {unread > 0 && (
              <button type="button" className="btn btn-ghost btn-compact" onClick={markAllNoticesRead}>
                모두 읽음
              </button>
            )}
          </div>
          {list.length === 0 ? (
            <p className="muted notice-empty">새 알림이 없어요.</p>
          ) : (
            <ul className="notice-list">
              {list.map((n) => {
                const v = noticeView(s, n);
                return (
                  <li key={n.id} className={n.read ? '' : 'unread'}>
                    <Link
                      to={v.to}
                      onClick={(e) => {
                        e.preventDefault();
                        markNoticeRead(n.id);
                        setOpen(false);
                        nav(v.to);
                      }}
                    >
                      {!n.read && <span className="sr-only">안 읽음, </span>}
                      <span className="notice-lead">{v.lead}</span>
                      <strong className="notice-title">{v.title}</strong>
                      <time className="notice-time" dateTime={n.createdAt}>
                        {timeAgo(n.createdAt)}
                      </time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <Link to="/notifications" className="notice-all" onClick={() => setOpen(false)}>
            모두 보기
          </Link>
        </div>
      )}
    </div>
  );
}
