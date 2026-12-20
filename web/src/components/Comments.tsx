import { useState, type FormEvent } from 'react';
import { addComment, commentsFor, deleteComment, useAppState, userById } from '../data/store';
import { timeAgo } from '../lib/format';
import { PersonLink } from './PersonLink';

export function Comments({ target, targetId }: { target: 'work' | 'idea'; targetId: number }) {
  const s = useAppState();
  const list = commentsFor(s, target, targetId);
  const [text, setText] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    addComment(target, targetId, body);
    setText('');
  };

  return (
    <section className="section" aria-labelledby={`c-${target}-${targetId}`}>
      <h2 id={`c-${target}-${targetId}`}>
        댓글 <span className="count">{list.length}</span>
      </h2>
      {list.length === 0 ? (
        <p className="muted">첫 댓글을 남겨 주세요.</p>
      ) : (
        <ul className="comment-list">
          {list.map((c) => {
            const u = userById(s, c.authorId);
            return (
              <li key={c.id}>
                <div className="comment-head">
                  <span className="avatar-sm" aria-hidden="true">
                    {u.name.slice(0, 1)}
                  </span>
                  <PersonLink id={c.authorId} strong team />
                  <span className="muted">· {timeAgo(c.createdAt)}</span>
                  {c.authorId === s.me && (
                    <button className="btn btn-ghost btn-compact" onClick={() => deleteComment(c.id)}>
                      삭제
                    </button>
                  )}
                </div>
                <p className="comment-body">{c.body}</p>
              </li>
            );
          })}
        </ul>
      )}
      <form className="comment-form" onSubmit={submit}>
        <label className="sr-only" htmlFor={`ct-${target}-${targetId}`}>
          댓글 쓰기
        </label>
        <textarea id={`ct-${target}-${targetId}`} className="input" rows={3} placeholder="궁금한 점이나 써 본 후기를 남겨 주세요" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="form-actions">
          <button className="btn btn-primary" disabled={!text.trim()}>
            댓글 등록
          </button>
        </div>
      </form>
    </section>
  );
}
