import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconAlert } from './Icons';

/**
 * 저장하지 않은 입력이 있을 때 떠나기 경고.
 *
 * - 브라우저 닫기·새로 고침·바깥 주소로 이동: beforeunload (브라우저 기본 확인 창)
 * - 앱 안 이동: 앱은 <BrowserRouter> 라서 react-router 의 useBlocker(데이터 라우터 전용)를 쓸 수 없다.
 *   그래서 문서 전체에서 같은 사이트 링크(<a href>) 누름과 상단 검색 폼(form[role=search]) 제출을
 *   캡처 단계에서 가로채고, 화면 안 대화상자로 묻는다. "나가기"를 누르면 그 이동을 그대로 이어 간다.
 * - 화면 안의 버튼 이동(올리기 탭 바꾸기 등)은 guard(go) 로 감싼다.
 * - 브라우저 뒤로 가기(popstate)는 막을 수 없다. 대신 자동 임시 저장이 입력을 남긴다.
 */
export function useLeaveGuard(dirty: boolean): { guard: (go: () => void) => void; dialog: ReactNode } {
  const nav = useNavigate();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const bypass = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || bypass.current || e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      // 바깥 주소는 beforeunload 가 맡는다. 같은 화면 안의 #이동은 막지 않는다.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      const to = url.pathname + url.search + url.hash;
      setPending(() => () => nav(to));
    };
    const onSubmit = (e: SubmitEvent) => {
      if (!dirtyRef.current || bypass.current) return;
      const form = e.target as HTMLFormElement;
      if (!form.matches?.('form[role="search"]')) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(() => () => {
        bypass.current = true;
        try {
          form.requestSubmit();
        } finally {
          bypass.current = false;
        }
      });
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [nav]);

  const guard = useCallback((go: () => void) => {
    if (dirtyRef.current) setPending(() => go);
    else go();
  }, []);

  const dialog = pending ? (
    <LeaveDialog
      onStay={() => setPending(null)}
      onLeave={() => {
        setPending(null);
        pending();
      }}
    />
  ) : null;

  return { guard, dialog };
}

function LeaveDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  const onStayRef = useRef(onStay);
  onStayRef.current = onStay;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    stayRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onStayRef.current();
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('keydown', k);
      // 계속 쓰기로 돌아오면 원래 있던 곳에 초점을 돌려준다.
      if (before?.isConnected) before.focus();
    };
  }, []);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onStay()}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-desc">
        <div className="modal-title warn">
          <IconAlert size={22} />
          <h2 id="leave-title">쓰던 내용이 있어요. 이 화면을 떠날까요?</h2>
        </div>
        <p id="leave-desc" className="muted">
          쓰던 글은 이 브라우저에 남아 있어서 다시 오면 이어서 쓸 수 있어요. 캡처와 파일은 남지 않아요.
        </p>
        <div className="form-actions leave-actions">
          <button type="button" className="btn" onClick={onLeave}>
            나가기
          </button>
          <button ref={stayRef} type="button" className="btn btn-primary" onClick={onStay}>
            계속 쓰기
          </button>
        </div>
      </div>
    </div>
  );
}
