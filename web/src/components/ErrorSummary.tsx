import { useEffect, useRef } from 'react';
import { IconAlert } from './Icons';

/** 움직임 줄이기 설정이면 바로 이동한다 */
const scrollMotion = (): ScrollBehavior =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/** 입력 오류 하나. field 는 그 입력칸(또는 칸을 감싼 영역)의 id. 칸이 없는 오류(서버 실패 등)는 비운다. */
export interface FieldErr {
  field?: string;
  msg: string;
}

const FOCUSABLE = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** id 의 칸으로 스크롤하고 초점을 준다. 칸을 감싼 영역이면 그 안의 첫 입력 요소에 초점을 준다. */
export function focusField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const target = el.matches(FOCUSABLE) ? el : el.querySelector<HTMLElement>(FOCUSABLE);
  el.scrollIntoView({ behavior: scrollMotion(), block: 'center' });
  (target ?? el).focus({ preventScroll: true });
}

export const errId = (field: string) => `${field}-err`;

/** aria-describedby 값: 빈 값은 빼고 잇는다 */
export const describedBy = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(' ') || undefined;

/**
 * 폼 위에 띄우는 오류 요약. 각 줄은 해당 입력칸으로 가는 링크.
 * focusKey 가 바뀔 때마다(= 올리기를 누를 때마다) 상자로 초점을 옮긴다.
 */
export function ErrorSummary({ errors, focusKey }: { errors: FieldErr[]; focusKey: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusKey || !ref.current) return;
    ref.current.focus({ preventScroll: true });
    ref.current.scrollIntoView({ behavior: scrollMotion(), block: 'start' });
  }, [focusKey]);

  if (!errors.length) return null;
  return (
    <div className="error-summary" role="alert" tabIndex={-1} ref={ref} aria-labelledby="error-summary-title">
      <strong id="error-summary-title" className="error-summary-title">
        <IconAlert size={18} /> 확인해 주세요 ({errors.length}건)
      </strong>
      <ul>
        {errors.map((e) => (
          <li key={(e.field ?? '') + e.msg}>
            {e.field ? (
              <a
                href={`#${e.field}`}
                onClick={(ev) => {
                  ev.preventDefault();
                  focusField(e.field!);
                }}
              >
                {e.msg}
              </a>
            ) : (
              e.msg
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 칸 아래 오류 문구. 칸의 aria-describedby 에 errId(field) 를 넣어 잇는다. */
export function FieldError({ field, msg }: { field: string; msg?: string }) {
  if (!msg) return null;
  return (
    <p className="field-error" id={errId(field)}>
      <IconAlert size={15} />
      {msg}
    </p>
  );
}
