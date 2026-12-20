import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminTabs } from '../components/AdminTabs';
import { Empty } from '../components/Bits';
import { DecisionDialog, ModHistory } from '../components/Moderation';
import { PersonLink } from '../components/PersonLink';
import { useAppState, userById, type PostKind } from '../data/store';
import type { Idea, ModEvent, Work } from '../data/types';
import { fmtDate, timeAgo } from '../lib/format';
import { MOD_ACTIONS, MOD_REASONS } from '../lib/moderation';
import { useTabs } from '../lib/useTabs';
import '../styles/moderation.css';

type Tab = 'review' | 'hidden' | 'log';
const TAB_KEYS: Tab[] = ['review', 'hidden', 'log'];
interface Item {
  kind: PostKind;
  post: Work | Idea;
}

const pathOf = (i: Item) => `/${i.kind === 'work' ? 'works' : 'ideas'}/${i.post.id}`;

/** 관리자: 비공개 글과 재검토 요청 */
export default function ModerationPage() {
  const s = useAppState();
  const [sp, setSp] = useSearchParams();
  const [dialog, setDialog] = useState<{ item: Item; mode: 'restore' | 'keep' } | null>(null);

  const all: Item[] = [...s.works.map((post) => ({ kind: 'work' as const, post })), ...s.ideas.map((post) => ({ kind: 'idea' as const, post }))];
  const review = all.filter((i) => i.post.mod?.status === 'review').sort((a, b) => a.post.mod!.request!.at.localeCompare(b.post.mod!.request!.at));
  const hidden = all.filter((i) => i.post.mod?.status === 'hidden').sort((a, b) => b.post.mod!.decidedAt.localeCompare(a.post.mod!.decidedAt));
  const log = all
    .flatMap((i) => (i.post.modLog ?? []).map((e) => ({ item: i, e })))
    .sort((a, b) => b.e.at.localeCompare(a.e.at));

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'review', label: '재검토 요청', count: review.length },
    { key: 'hidden', label: '비공개', count: hidden.length },
    { key: 'log', label: '처리 기록', count: log.length },
  ];
  const tab = (tabs.find((t) => t.key === sp.get('tab'))?.key ?? 'review') as Tab;
  const { tabProps, panelProps } = useTabs({
    keys: TAB_KEYS,
    selected: tab,
    onSelect: (k) => setSp(k === 'review' ? {} : { tab: k }, { replace: true }),
    panel: 'single',
    idBase: 'mod',
  });

  return (
    <section className="users-page">
      <AdminTabs />
      <div className="users-heading">
        <div>
          <small>관리자</small>
          <h1>게시물 관리</h1>
        </div>
      </div>
      <p className="category-help">
        취지에 맞지 않거나 문제가 있는 작업물·아이디어는 상세 화면의 <strong>비공개로 바꾸기</strong>로 다른 사람에게 보이지 않게 해요. 작성자는 사유를 보고 고친 뒤
        재검토를 요청하고, 여기서 다시 공개하거나 비공개를 유지해요.
      </p>

      <div className="tabs" role="tablist" aria-label="게시물 관리">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            {...tabProps(t.key)}
            className={'tab' + (tab === t.key ? ' active' : '')}
            onClick={() => setSp(t.key === 'review' ? {} : { tab: t.key }, { replace: true })}
          >
            {t.label}
            <span className="count">{t.count}</span>
          </button>
        ))}
      </div>

      <div {...panelProps()}>
        {tab === 'review' &&
          (review.length ? (
            <ul className="mod-list">
              {review.map((i) => (
                <ModItem key={i.kind + i.post.id} item={i} onDecide={(mode) => setDialog({ item: i, mode })} />
              ))}
            </ul>
          ) : (
            <Empty>재검토를 기다리는 글이 없어요.</Empty>
          ))}
        {tab === 'hidden' &&
          (hidden.length ? (
            <ul className="mod-list">
              {hidden.map((i) => (
                <ModItem key={i.kind + i.post.id} item={i} onDecide={(mode) => setDialog({ item: i, mode })} />
              ))}
            </ul>
          ) : (
            <Empty>비공개인 글이 없어요.</Empty>
          ))}
        {tab === 'log' &&
          (log.length ? (
            <div className="trend-board-wrap">
              <table className="mod-log-table">
                <caption className="sr-only">처리 기록, 최근 순</caption>
                <thead>
                  <tr>
                    <th scope="col">시각</th>
                    <th scope="col">처리</th>
                    <th scope="col">글</th>
                    <th scope="col">처리한 사람</th>
                    <th scope="col">사유·내용</th>
                  </tr>
                </thead>
                <tbody>
                  {log.map(({ item, e }: { item: Item; e: ModEvent }, n) => (
                    <tr key={n}>
                      <td>
                        <time dateTime={e.at}>{fmtDate(e.at)}</time>
                      </td>
                      <td>{MOD_ACTIONS[e.action]}</td>
                      <td>
                        <span className="type-tag">{item.kind === 'work' ? '작업물' : '아이디어'}</span> <Link to={pathOf(item)}>{item.post.title}</Link>
                      </td>
                      <td>{userById(s, e.by).name}</td>
                      <td className="note">
                        {e.reason && <strong>{MOD_REASONS[e.reason].label} </strong>}
                        {e.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>아직 처리 기록이 없어요.</Empty>
          ))}
      </div>

      {dialog && <DecisionDialog kind={dialog.item.kind} post={dialog.item.post} mode={dialog.mode} onClose={() => setDialog(null)} />}
    </section>
  );
}

function ModItem({ item, onDecide }: { item: Item; onDecide: (mode: 'restore' | 'keep') => void }) {
  const m = item.post.mod!;
  const review = m.status === 'review';
  return (
    <li className="mod-item">
      <div className="mod-item-head">
        <span className="type-tag">{item.kind === 'work' ? '작업물' : '아이디어'}</span>
        <span className="type-tag mod-tag">{MOD_REASONS[m.reason].label}</span>
        <Link to={pathOf(item)} className="mod-item-title">
          {item.post.title}
        </Link>
      </div>
      <dl className="mod-facts">
        <div>
          <dt>작성자</dt>
          <dd>
            <PersonLink id={item.post.authorId} team />
          </dd>
        </div>
        <div>
          <dt>사유</dt>
          <dd>
            {m.note} <span className="muted">· {fmtDate(m.hiddenAt)}</span>
          </dd>
        </div>
        {m.reply && (
          <div>
            <dt>지난 답변</dt>
            <dd>{m.reply}</dd>
          </div>
        )}
        {review ? (
          <div>
            <dt>고친 내용</dt>
            <dd>
              {m.request!.note} <span className="muted">· {timeAgo(m.request!.at)} 요청</span>
            </dd>
          </div>
        ) : (
          <div>
            <dt>상태</dt>
            <dd className="muted">{m.editedAt && m.editedAt > m.decidedAt ? '작성자가 고쳤고 아직 요청하지 않았어요' : '작성자가 고치기를 기다리고 있어요'}</dd>
          </div>
        )}
      </dl>
      <div className="mod-actions">
        <Link to={pathOf(item)} className="btn">
          글 보기
        </Link>
        <button type="button" className="btn btn-primary" onClick={() => onDecide('restore')}>
          다시 공개
        </button>
        {review && (
          <button type="button" className="btn" onClick={() => onDecide('keep')}>
            비공개 유지
          </button>
        )}
      </div>
      <ModHistory post={item.post} />
    </li>
  );
}
