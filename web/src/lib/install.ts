/**
 * 스킬 설치 명령 두 가지 형태.
 *
 * - 터미널: `claude plugin install <플러그인> --marketplace <설치 목록>`
 *   (설치 목록이 아직 없으면 claude 가 먼저 추가한다. `claude plugin install --help` 참고)
 * - Claude Code 안에서(입력창 슬래시 명령):
 *   1. `/plugin marketplace add <설치 목록>`
 *   2. `/plugin install <플러그인>@<설치 목록 이름>`
 *   설치 목록 이름은 marketplace.json 의 name 이다. 읽지 못하면 `@이름` 없이 플러그인 이름만 쓴다
 *   (추가된 설치 목록에서 찾아 설치한다).
 *
 * 명령에 들어가는 값은 화면에 보여 주기 전에 매번 검사한다(skill.ts 와 같은 규칙).
 */
import { useEffect, useState } from 'react';
import type { SkillInfo } from '../data/types';
import { installCommand, validMarketplace, validPlugin } from './skill';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

export const terminalCommand = (s: SkillInfo): string | null => installCommand(s);

/** Claude Code 입력창에 한 줄씩 넣는 슬래시 명령 두 개 */
export function slashCommands(s: SkillInfo, marketplaceName?: string | null): [string, string] | null {
  if (!validPlugin(s.plugin) || !validMarketplace(s.marketplace)) return null;
  const target = marketplaceName && NAME.test(marketplaceName) ? `${s.plugin}@${marketplaceName}` : s.plugin;
  return [`/plugin marketplace add ${s.marketplace}`, `/plugin install ${target}`];
}

/* ---------- 설치 목록 이름 읽기 ---------- */

const cache = new Map<string, Promise<string | null>>();

/** marketplace.json 을 읽을 주소. 코드뜰 서버 것은 같은 출처(/plugins/…)로 읽는다. */
function manifestUrl(marketplace: string, internal: boolean): string | null {
  if (REPO.test(marketplace)) return `https://raw.githubusercontent.com/${marketplace}/HEAD/.claude-plugin/marketplace.json`;
  if (internal && /\/plugins\/marketplace\.json$/.test(marketplace)) return '/plugins/marketplace.json';
  if (/^https?:\/\//.test(marketplace) && /\.json$/.test(marketplace)) return marketplace;
  return null;
}

function fetchName(url: string): Promise<string | null> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && typeof j.name === 'string' && NAME.test(j.name) && j.name.length <= 64 ? j.name : null))
      .catch(() => null);
    cache.set(url, p);
  }
  return p;
}

/** 설치 목록 이름(marketplace.json 의 name). 모르면 null */
export function useMarketplaceName(s: SkillInfo, internal: boolean): string | null {
  const url = validMarketplace(s.marketplace) ? manifestUrl(s.marketplace, internal) : null;
  const [name, setName] = useState<{ url: string; name: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    void fetchName(url).then((n) => alive && setName({ url, name: n }));
    return () => {
      alive = false;
    };
  }, [url]);
  return name && name.url === url ? name.name : null;
}
