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

export function useSettings(): Settings {
  const [s, setS] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    let live = true;
    loadSettings().then((v) => live && setS(v));
    return () => { live = false; };
  }, []);
  return s;
}
