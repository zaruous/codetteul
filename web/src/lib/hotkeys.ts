/*
 * 키보드 단축키 공통 규칙.
 * - 글을 쓰는 칸(입력·글상자·선택·contenteditable)에 초점이 있으면 한 글자 단축키(/, ?)는 쓰지 않는다.
 * - 한글 조합 중(isComposing)에는 어떤 단축키도 받지 않는다.
 * - Ctrl+K(맥은 ⌘K)는 글을 쓰는 중에도 받는다.
 */

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

/** 명령 팔레트 단축키 표기 */
export const PALETTE_KEYS = IS_MAC ? ['⌘', 'K'] : ['Ctrl', 'K'];

export function isEditable(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return false;
  return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') || el.isContentEditable;
}

/** 단축키 대화상자가 아닌 다른 대화상자(내 정보 설정 등)가 열려 있는지 */
export const otherDialogOpen = () => !!document.querySelector('dialog[open]:not([data-hotkey-dialog])');

/** 한 글자 단축키(/, ?)를 받아도 되는지 */
export function plainKeyOk(e: KeyboardEvent): boolean {
  return !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable(e.target) && !otherDialogOpen();
}

/** Ctrl+K(맥은 ⌘K)인지 */
export function isPaletteKey(e: KeyboardEvent): boolean {
  if (e.isComposing || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return false;
  return IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}

/** 목록 안에서 화살표로 옮길 다음 위치(끝에서 처음으로 돈다). 목록이 비면 -1. */
export function stepIndex(cur: number, delta: 1 | -1, count: number): number {
  if (!count) return -1;
  if (cur < 0) return delta > 0 ? 0 : count - 1;
  return (cur + delta + count) % count;
}
