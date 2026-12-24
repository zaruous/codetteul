import { useEffect, useState } from 'react';
import { api } from './api';

/** 서버 설정(server/config/application.yml) 중 화면 안내와 미리 검사에 쓰는 값 */
export interface Settings {
  skillZipMb: number;
  emailCodeMinutes: number;
  emailResendSeconds: number;
  /** 회사 계정 로그인 버튼 글자. 서버에서 꺼 두면 null */
  oauthLabel?: string | null;
  /** GitHub 트렌딩 게시판을 쓰는지 (메뉴에 보일지) */
  githubTrending?: boolean;
}

/** 서버에 닿기 전이나 실패했을 때 쓰는 값 (application.yml 기본값과 같게 둔다) */
export const DEFAULT_SETTINGS: Settings = { skillZipMb: 50, emailCodeMinutes: 10, emailResendSeconds: 60 };

let loading: Promise<Settings> | null = null;

export function loadSettings(): Promise<Settings> {
  loading ??= api<Settings>('/settings').catch(() => {
    loading = null;
    return DEFAULT_SETTINGS;
  });
  return loading;
}

const listeners = new Set<() => void>();

/** 관리자가 서버 설정을 바꾼 뒤 부른다. 열려 있는 화면(메뉴 등)이 새 값을 다시 받는다. */
export function reloadSettings() {
  loading = null;
  listeners.forEach((f) => f());
}

export function useSettings(): Settings {
  const [s, setS] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    let live = true;
    const read = () => void loadSettings().then((v) => live && setS(v));
    read();
    listeners.add(read);
    return () => {
      live = false;
      listeners.delete(read);
    };
  }, []);
  return s;
}
