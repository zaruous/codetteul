/**
 * 스킬(Claude Code 플러그인) 설치 정보.
 *
 * 설치 명령은 사용자가 터미널에 그대로 붙여 넣으므로, 명령에 들어가는 값은
 * 화면에 보여 주기 전에 매번 엄격하게 검사한다(게시글 데이터를 믿지 않는다).
 */
import type { SkillComponents, SkillInfo } from '../data/types';
import { api } from './api';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const URL_RE = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~/-]*)?$/;

/** 분류 코드가 스킬인지: work-skill, nonwork-skill, skill */
export const isSkillType = (code: string) => /(^|-)skill$/.test(code);

export const validPlugin = (s: string) => s.length >= 2 && s.length <= 64 && NAME.test(s);
export const validMarketplace = (s: string) => REPO.test(s) || (s.length <= 300 && URL_RE.test(s));

export function installCommand(s: SkillInfo): string | null {
  if (!validPlugin(s.plugin) || !validMarketplace(s.marketplace)) return null;
  return `claude plugin install ${s.plugin} --marketplace ${s.marketplace}`;
}

export function componentsText(c?: SkillComponents): string {
  if (!c) return '';
  const parts = [`스킬 ${c.skills}`];
  if (c.commands) parts.push(`명령 ${c.commands}`);
  if (c.agents) parts.push(`에이전트 ${c.agents}`);
  if (c.hooks) parts.push('훅');
  if (c.mcp) parts.push('MCP 서버');
  return parts.join(' · ');
}

/** 저장소 링크 버튼 이름 */
export function repoLabel(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (host === 'github.com' || host.endsWith('.github.com')) return 'GitHub에서 보기';
    if (host.includes('gitlab')) return 'GitLab에서 보기';
  } catch {
    /* 아래 기본값 */
  }
  return '저장소 보기';
}

/* ---------- 코드뜰 서버: 내가 만든 스킬 배포 ---------- */

export interface ZipFinding {
  file: string;
  line: number;
  kind: string;
  masked: string;
}

export interface SkillUpload {
  name: string;
  version: string;
  description: string;
  sha256: string;
  size: number;
  components: SkillComponents;
  findings: ZipFinding[];
  latest: string | null;
  marketplace: string;
  marketplace_name: string;
}

export interface SkillVersion {
  version: string;
  description: string;
  sha256: string;
  size: number;
  components: SkillComponents;
  published: boolean;
  created_at: string;
}

export interface SkillPackage {
  name: string;
  owner_id: string;
  mine: boolean;
  marketplace: string;
  marketplace_name: string;
  versions: SkillVersion[];
}

export function uploadSkill(file: File, version?: string): Promise<SkillUpload> {
  const zip = new Blob([file], { type: 'application/zip' });
  const q = version?.trim() ? `?version=${encodeURIComponent(version.trim())}` : '';
  return api<SkillUpload>(`/skills/packages${q}`, 'POST', zip);
}

export const publishSkill = (name: string, version: string) =>
  api<SkillVersion>(`/skills/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}/publish`, 'POST');

export const getSkill = (name: string) => api<SkillPackage>(`/skills/${encodeURIComponent(name)}`);

/** 게시한 버전의 ZIP 주소(로그인 없이 받는 경로) */
export const skillZipUrl = (name: string, version: string) => `/plugins/${name}/${version}.zip`;

/* ---------- GitHub: 외부 스킬 불러오기 ---------- */

export interface GithubPlugin {
  name: string;
  description: string;
  version?: string;
}

export interface GithubSkill {
  /** owner/repo */
  repo: string;
  url: string;
  plugins: GithubPlugin[];
  author?: string;
  license?: string;
}

/** owner/repo, https://github.com/owner/repo(.git)(/tree/…) → owner/repo */
export function parseGithub(input: string): string | null {
  const v = input.trim();
  if (REPO.test(v)) return v.replace(/\.git$/, '');
  const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(v);
  return m ? `${m[1]}/${m[2]}` : null;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

async function getJson(url: string): Promise<Record<string, any> | null> {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(String(res.status));
  return res.json().catch(() => null);
}

export async function loadGithub(input: string): Promise<GithubSkill> {
  const repo = parseGithub(input);
  if (!repo) throw new Error('GitHub 저장소 주소를 확인해 주세요. 예: https://github.com/owner/repo');
  const raw = (path: string) => `https://raw.githubusercontent.com/${repo}/HEAD/${path}`;
  let market, plugin, meta;
  try {
    [market, plugin, meta] = await Promise.all([
      getJson(raw('.claude-plugin/marketplace.json')),
      getJson(raw('.claude-plugin/plugin.json')),
      getJson(`https://api.github.com/repos/${repo}`),
    ]);
  } catch {
    throw new Error('GitHub에서 정보를 읽지 못했어요. 사내망에서 GitHub가 막혀 있거나 잠시 요청이 많을 수 있어요.');
  }
  if (!meta && !market) throw new Error('저장소를 찾을 수 없어요. 공개 저장소인지 확인해 주세요.');
  const list: any[] = Array.isArray(market?.plugins) ? market.plugins : [];
  const rootSource = (p: any) => p?.source === './' || p?.source === '.';
  const plugins = list
    .filter((p) => validPlugin(text(p?.name)))
    .map((p) => ({
      name: text(p.name),
      description: text(p.description) || (rootSource(p) ? text(plugin?.description) : '') || text(meta?.description),
      version: text(p.version) || (rootSource(p) ? text(plugin?.version) : '') || undefined,
    }));
  if (!plugins.length) {
    throw new Error('이 저장소에는 Claude Code 설치 목록(.claude-plugin/marketplace.json)이 없어서 설치 명령을 만들 수 없어요.');
  }
  const license = text(plugin?.license) || text(meta?.license?.spdx_id);
  return {
    repo,
    url: `https://github.com/${repo}`,
    plugins,
    author: text(plugin?.author?.name) || text(market?.owner?.name) || text(meta?.owner?.login) || undefined,
    license: license && license !== 'NOASSERTION' ? license : undefined,
  };
}
