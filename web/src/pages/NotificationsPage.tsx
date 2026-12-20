import { Link } from 'react-router-dom';
import { Breadcrumb, Empty } from '../components/Bits';
import { markAllNoticesRead, markNoticeRead, noticesFor, unreadCount, useAppState } from '../data/store';
import { timeAgo } from '../lib/format';
import { noticeView } from '../lib/notice';
import '../styles/notices.css';

export default function NotificationsPage() {
  const s = useAppState();
  const list = noticesFor(s);
  const unread = unreadCount(s);
  return (
    <div className="notices-page">
      <Breadcrumb items={[{ label: '홈', to: '/' }, { label: '알림' }]} />
      <div className="page-head notices-head">
        <h1>알림</h1>
        {unread > 0 && (
          <button type="button" className="btn" onClick={markAllNoticesRead}>
            모두 읽음 ({unread})
          </button>
        )}
      </div>
      <p className="muted notices-help">내 작업물·아이디어에 달린 댓글, 공감하거나 만들기로 한 아이디어의 진행 소식을 알려 드려요.</p>
      {list.length === 0 ? (
        <Empty>아직 알림이 없어요.</Empty>
      ) : (
        <ul className="notice-list notice-list-page">
          {list.map((n) => {
            const v = noticeView(s, n);
            return (
              <li key={n.id} className={n.read ? '' : 'unread'}>
                <Link to={v.to} onClick={() => markNoticeRead(n.id)}>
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
    </div>
  );
}
