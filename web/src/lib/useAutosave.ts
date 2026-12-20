import { useCallback, useEffect, useRef } from 'react';

/**
 * 이 브라우저에만 하는 자동 임시 저장(localStorage).
 * 버튼으로 하는 "임시 저장"(drafts)과는 따로 둔다. 화면에 보이는 저장은 "임시 저장" 하나뿐이고,
 * 이것은 실수로 떠났을 때 입력을 되살리기 위한 조용한 백업이다.
 */

export interface AutosaveData<T> {
  payload: T;
  /** 이어 쓰던 임시 저장(drafts) id. 다시 불러오면 같은 임시 저장을 고쳐 쓴다. */
  draftId?: string;
  /** 저장하지 못한 캡처·파일이 있었음 */
  droppedFiles?: boolean;
}

export interface AutosaveRecord<T> extends AutosaveData<T> {
  savedAt: string;
}

/** 입력이 멈춘 뒤 저장하기까지 기다리는 시간 */
const DELAY_MS = 2000;

export const autosaveKey = (user: string, tab: string, suffix = '') => `codetteul.autosave.${user}.${tab}${suffix}`;

export function readAutosave<T>(key: string): AutosaveRecord<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const r = JSON.parse(raw) as AutosaveRecord<T>;
    return r && typeof r === 'object' && r.payload ? r : null;
  } catch {
    return null;
  }
}

export function clearAutosave(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 저장소를 못 쓰는 브라우저 */
  }
}

/**
 * data 가 바뀌면 2초 뒤 저장한다. data 가 null 이면(남길 내용이 없으면) 지운다.
 * data 가 undefined 이면 저장된 것을 건드리지 않는다(되살릴지 묻는 동안).
 * 화면을 떠나거나(unmount) 탭을 닫을 때(pagehide)는 기다리지 않고 바로 저장한다.
 * clear() 는 등록에 성공했을 때 부른다: 저장을 지우고, 떠날 때 다시 쓰지 않는다.
 */
export function useAutosave<T>(key: string, data: AutosaveData<T> | null | undefined) {
  const skip = data === undefined;
  const json = data ? JSON.stringify(data) : null;
  const latest = useRef<string | null>(json);
  const timer = useRef<number | undefined>(undefined);
  const keyRef = useRef(key);
  keyRef.current = key;

  const write = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const k = keyRef.current;
    const v = latest.current;
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify({ ...(JSON.parse(v) as AutosaveData<T>), savedAt: new Date().toISOString() }));
    } catch {
      /* 용량 초과 등: 자동 저장은 조용히 포기한다 */
    }
  }, []);

  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (skip) return;
    latest.current = json;
    timer.current = window.setTimeout(write, DELAY_MS);
  }, [json, skip, write]);

  useEffect(() => {
    const onHide = () => {
      if (timer.current !== undefined) write();
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      if (timer.current !== undefined) write();
    };
  }, [key, write]);

  const clear = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    latest.current = null;
    clearAutosave(keyRef.current);
  }, []);

  return { clear };
}
