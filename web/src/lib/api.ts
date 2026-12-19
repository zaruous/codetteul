export interface Account {
  id: string;
  login: string;
  email: string | null;
  name: string;
  team: string;
  admin: boolean;
  active: boolean;
}

/** body 가 Blob(File)이면 그대로, 아니면 JSON 으로 보낸다. */
export async function api<T = void>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  const res = await fetch('/api' + path, {
    method,
    headers: raw ? { 'Content-Type': body.type || 'application/octet-stream' } : body ? { 'Content-Type': 'application/json' } : {},
    body: raw ? body : JSON.stringify(body),
  }).catch(() => { throw new Error('서버에 연결할 수 없어요.'); });
  if (!res.ok) {
    const message = res.status >= 500 ? '서버에서 처리하지 못했어요.' : await res.text();
    const error = new Error(message || '요청을 처리하지 못했어요.');
    error.name = String(res.status);
    throw error;
  }
  return res.status === 204 ? undefined as T : res.json();
}
