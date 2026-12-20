import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '../data/store';
import '../styles/cards-extra.css';

const keyOf = (userId: string) => `codetteul.welcome.${userId}`;

function seen(userId: string) {
  try {
    return localStorage.getItem(keyOf(userId)) === '1';
  } catch {
    return false;
  }
}

/** 처음 들어온 사람에게 코드뜰이 무엇인지 한두 문장으로 알린다. 닫으면 사람마다 기억한다. */
export function WelcomeBanner() {
  const { me } = useAppState();
  const [hidden, setHidden] = useState(() => !me || seen(me));
  if (hidden || !me) return null;

  const close = () => {
    try {
      localStorage.setItem(keyOf(me), '1');
    } catch {
      /* 저장이 막혀 있으면 이번 화면에서만 닫는다 */
    }
    setHidden(true);
  };

  return (
    <section className="welcome" aria-labelledby="welcome-h">
      <div className="welcome-body">
        <h2 id="welcome-h">코드뜰에 오신 것을 환영해요</h2>
        <p>
          동료가 만든 도구·스킬 같은 <Link to="/work">작업물을 둘러보고</Link>, 내 것을 <Link to="/new?tab=work">올리고</Link>, 있으면 좋을 도구는{' '}
          <Link to="/ideas">아이디어</Link>로 나눠요.
        </p>
      </div>
      <button type="button" className="icon-btn welcome-close" onClick={close} aria-label="안내 닫기">
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </section>
  );
}
