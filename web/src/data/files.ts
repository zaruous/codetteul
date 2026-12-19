/**
 * 업로드 파일 저장소(시안용, 메모리).
 * 서버 연결 후에는 POST /api/uploads/image 가 돌려주는 /files/:id 주소를 그대로 쓴다.
 */
const files = new Map<string, string>();

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_ZIP_BYTES = 50 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** 이미지 파일을 등록하고 /files/:id 주소를 돌려준다. */
export async function registerImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('이미지 파일만 올릴 수 있어요.');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('이미지는 10MB까지 올릴 수 있어요.');
  const id = Math.random().toString(36).slice(2, 10);
  files.set(id, await readAsDataUrl(file));
  return `/files/${id}`;
}

/** /files/:id 주소를 실제로 표시할 주소로 바꾼다. 모르는 주소면 null. */
export function resolveFileUrl(url: string): string | null {
  if (url.startsWith('/files/')) return files.get(url.slice('/files/'.length)) ?? null;
  if (url.startsWith('data:image/')) return url;
  return null;
}

export const displayUrl = (url: string) => resolveFileUrl(url) ?? url;
