/**
 * 복사 공통 함수. 설치 명령·호출 예시·프롬프트 복사 버튼이 모두 이것을 쓴다.
 *
 * - http 로 접속하면 Clipboard API 를 못 쓰므로 예전 방식(textarea + execCommand)으로도 시도한다.
 * - 성공하면 화면 읽기 프로그램에 "복사했어요"를 알린다(aria-live="polite" 영역).
 * - 실패하면 알림(토스트)으로 직접 복사하라고 안내한다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { showToast } from '../data/store';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/* ---------- 화면 읽기 알림 ---------- */

let liveRegion: HTMLElement | null = null;
let liveTimer: ReturnType<typeof setTimeout> | undefined;

function region(): HTMLElement {
  if (liveRegion && document.body.contains(liveRegion)) return liveRegion;
  const el = document.createElement('div');
  el.className = 'sr-only';
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  el.dataset.region = 'copy';
  document.body.appendChild(el);
  liveRegion = el;
  return el;
}

/** 화면 읽기 프로그램에 짧게 알린다. 같은 문구를 연달아 알려도 다시 읽히도록 비웠다가 채운다. */
export function announce(message: string) {
  const el = region();
  el.textContent = '';
  clearTimeout(liveTimer);
  // 영역을 막 만들었을 때도 읽히도록 조금 뒤에 채운다
  liveTimer = setTimeout(() => {
    el.textContent = message;
  }, 60);
}

/** 복사 + 성공 알림 / 실패 안내 */
export async function copyWithFeedback(
  text: string,
  failMessage = '복사하지 못했어요. 글자를 직접 선택해 복사해 주세요.',
): Promise<boolean> {
  const ok = await copyText(text);
  if (ok) announce('복사했어요');
  else showToast(failMessage);
  return ok;
}

/** 복사 버튼용: [copied, copy] — copied 는 성공 뒤 1.5초 동안 true(체크 아이콘 표시용) */
export function useCopy(failMessage?: string): [boolean, (text: string) => Promise<boolean>] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(
    async (text: string) => {
      const ok = await copyWithFeedback(text, failMessage);
      if (ok) {
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      }
      return ok;
    },
    [failMessage],
  );
  return [copied, copy];
}

/** 명령 칸을 누르거나 초점이 오면 전체를 선택한다(복사가 막혔을 때 직접 복사하기 쉽게). */
export function selectAll(el: HTMLElement) {
  const sel = window.getSelection();
  if (!sel) return;
  // 사용자가 일부를 끌어 선택하는 중이면 건드리지 않는다
  if (!sel.isCollapsed && el.contains(sel.anchorNode)) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}
