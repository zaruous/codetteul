/**
 * 등록 전 민감 정보 검사. 서버의 sensitive.rs 와 같은 규칙을 쓴다.
 * 찾은 값은 화면에 그대로 보여 주지 않고 앞부분만 남겨 가린다.
 */
export interface Finding {
  kind: string;
  field: string;
  line: number;
  masked: string;
}

const RULES: { kind: string; re: RegExp }[] = [
  { kind: '개인 키', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { kind: 'GitLab 토큰', re: /\bglpat-[A-Za-z0-9_-]{20,}/g },
  { kind: 'GitHub 토큰', re: /\bgh[pousr]_[A-Za-z0-9]{30,}/g },
  { kind: 'AWS 액세스 키', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: 'API 키', re: /\bsk-[A-Za-z0-9_-]{20,}/g },
  { kind: 'Slack 토큰', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { kind: 'JWT', re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  { kind: '주소에 들어간 계정·비밀번호', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@/gi },
  {
    kind: '비밀번호·키 값',
    re: /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|private[_-]?token)\s*[:=]\s*["']?[^\s"'<>]{4,}/gi,
  },
  {
    kind: 'IP 주소',
    // 앞뒤로 숫자·점이 이어지면(SVG 경로 .59.3.45.32, 버전 1.2.3.4.5) IP 로 보지 않는다.
    re: /(?<![\d.])\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b(?!\.\d)/g,
  },
];

const IGNORED_IPS = new Set(['127.0.0.1', '0.0.0.0']);

function mask(s: string) {
  const keep = Math.min(6, Math.ceil(s.length / 3));
  return s.slice(0, keep) + '•'.repeat(Math.min(10, Math.max(4, s.length - keep)));
}

export function scanSensitive(fields: { name: string; text: string }[]): Finding[] {
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const f of fields) {
    if (!f.text) continue;
    const lines = f.text.split('\n');
    lines.forEach((text, i) => {
      for (const rule of RULES) {
        rule.re.lastIndex = 0;
        for (const m of text.matchAll(rule.re)) {
          const v = m[0];
          if (rule.kind === 'IP 주소' && IGNORED_IPS.has(v)) continue;
          const key = `${f.name}|${i}|${m.index}`;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ kind: rule.kind, field: f.name, line: i + 1, masked: mask(v) });
        }
      }
    });
  }
  return out;
}

export function summarizeKinds(findings: Finding[]) {
  return Array.from(new Set(findings.map((f) => f.kind))).join(', ');
}
