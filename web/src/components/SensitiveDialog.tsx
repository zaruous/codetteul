import { useEffect, useRef } from 'react';
import type { Finding } from '../lib/sensitive';
import { IconAlert } from './Icons';

export function SensitiveDialog({ findings, onFix, onForce }: { findings: Finding[]; onFix: () => void; onForce: () => void }) {
  const fixRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    fixRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFix();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onFix]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onFix()}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="sens-title" aria-describedby="sens-desc">
        <div className="modal-title warn">
          <IconAlert size={22} />
          <h2 id="sens-title">민감 정보로 보이는 내용이 있어요</h2>
        </div>
        <p id="sens-desc" className="muted">
          등록하면 사내 누구나 볼 수 있어요. 아래 항목을 지우거나 가린 뒤 올려 주세요.
        </p>
        <ul className="finding-list">
          {findings.map((f, i) => (
            <li key={i}>
              <strong>{f.kind}</strong>
              <span className="muted">
                {f.field} {f.line}번째 줄
              </span>
              <code>{f.masked}</code>
            </li>
          ))}
        </ul>
        <div className="form-actions">
          <button className="btn" onClick={onForce}>
            확인했고 그대로 등록
          </button>
          <button ref={fixRef} className="btn btn-primary" onClick={onFix}>
            돌아가서 고치기
          </button>
        </div>
      </div>
    </div>
  );
}
