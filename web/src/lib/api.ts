export interface Account {
  id: string;
  login: string;
  email: string | null;
  name: string;
  team: string;
  admin: boolean;
  active: boolean;
  /** 비밀번호 로그인을 쓸 수 있는 계정인지 (회사 계정으로만 만든 계정은 false) */
  password?: boolean;
}

/**
 * 로그인한 동안 App 이 등록한다. 요청이 401(세션 만료)을 받으면 다시 로그인 창을 띄우고,
 * 같은 사람으로 다시 로그인하면 true 를 돌려준다. 그러면 그 요청을 한 번 더 보낸다.
 */
let onExpired: (() => Promise<boolean>) | null = null;
export function setExpiredHandler(handler: (() => Promise<boolean>) | null) {
  onExpired = handler;
}
/** 로그인·가입 요청의 401 은 "만료"가 아니라 입력 오류다. */
const NO_RELOGIN = /^\/(login|logout|signup|email-code|password-reset|settings)(\/|\?|$)/;

/** body 가 Blob(File)이면 그대로, 아니면 JSON 으로 보낸다. */
export async function api<T = void>(path: string, method = 'GET', body?: unknown, opts: { relogin?: boolean } = {}): Promise<T> {
  const raw = body instanceof Blob;
  const send = () =>
    fetch('/api' + path, {
      method,
      headers: raw ? { 'Content-Type': body.type || 'application/octet-stream' } : body ? { 'Content-Type': 'application/json' } : {},
      body: raw ? body : JSON.stringify(body),
    }).catch(() => { throw new Error('서버에 연결할 수 없어요.'); });
  let res = await send();
  if (res.status === 401 && onExpired && opts.relogin !== false && !NO_RELOGIN.test(path)) {
    if (await onExpired()) res = await send();
  }
  if (!res.ok) {
    const message = res.status >= 500 ? '서버에서 처리하지 못했어요.' : await res.text();
    const error = new Error(message || '요청을 처리하지 못했어요.');
    error.name = String(res.status);
    throw error;
  }
  return res.status === 204 ? undefined as T : res.json();
}

/** 회사 계정(OIDC) 로그인 시작 주소. popup 이면 끝나고 창을 닫으며 opener 에 알린다. */
export function oauthStartUrl(next: string, popup = false): string {
  return `/api/oauth/start?next=${encodeURIComponent(next)}${popup ? '&popup=1' : ''}`;
}
