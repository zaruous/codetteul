import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useSettings } from '../lib/settings';

/** reset: 비밀번호 찾기용. 가입된 이메일로만 번호를 보낸다. */
export default function EmailField({ current, disabled, reset }: { current?: string | null; disabled: boolean; reset?: boolean }) {
  const profile = current !== undefined;
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(current ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [wait, setWait] = useState(0);
  // 비밀번호 찾기: 인증번호 유효 시간. 백그라운드 탭에서 타이머가 늦어져도 맞게 마감 시각으로 센다.
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const { emailCodeMinutes, emailResendSeconds } = useSettings();
  const email = value.trim().toLowerCase();
  const changed = email !== (current ?? '');

  useEffect(() => {
    if (!wait) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (!deadline || deadline <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deadline, now > deadline]);

  async function send() {
    if (!input.current?.reportValidity() || !email) return;
    setSending(true);
    setError('');
    setMessage('');
    try {
      const result = await api<{ local: boolean }>('/email-code', 'POST', { email, profile, reset: !!reset });
      setWait(emailResendSeconds);
      if (reset) {
        setNow(Date.now());
        setDeadline(Date.now() + emailCodeMinutes * 60_000);
      }
      setMessage(result.local ? '개발 모드 · data/mail 폴더의 최신 .eml 파일에서 번호를 확인하세요.' : '이메일로 인증번호를 보냈어요. 스팸함도 확인해 주세요.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="email-field">
      <label htmlFor="account-email">이메일 {current && !changed && <span>인증 완료</span>}</label>
      <div className="email-line">
        <input id="account-email" className="input" type="email" ref={input} name="email" autoComplete="email"
          placeholder="name@example.com" required={!profile || !!current} maxLength={254} value={value}
          readOnly={sending || disabled} onChange={e => {
            setValue(e.target.value);
            setError('');
            setMessage('');
            setWait(0);
            setDeadline(0);
          }} />
        {(!current || changed) && <button className="btn btn-outline-accent" type="button"
          disabled={disabled || sending || !email || wait > 0} onClick={send}>
          {sending ? '발송 중…' : wait ? wait + '초 후 재발송' : message ? '재발송' : '인증번호 받기'}
        </button>}
      </div>
      {error && <p role="alert">{error}</p>}
      {message && <small role="status">{message}</small>}
      {changed && email && <label>이메일 인증번호
        <span className="email-line">
          <input key={email} name="emailCode" className="input" required autoComplete="one-time-code" inputMode="numeric"
            pattern="[0-9]{6}" maxLength={6} placeholder="숫자 6자리" />
          {deadline > 0 && left > 0 && <span className="code-timer" aria-label={`남은 시간 ${Math.floor(left / 60)}분 ${left % 60}초`}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
        </span>
        <small>{emailCodeMinutes}분 안에 번호를 입력하고 {profile ? '저장' : reset ? '비밀번호 변경' : '회원가입'}을 누르면 인증됩니다.</small>
      </label>}
      {deadline > 0 && left === 0 && <p role="alert">인증번호 유효 시간이 지났어요. 재발송을 눌러 다시 받아 주세요.</p>}
    </div>
  );
}
