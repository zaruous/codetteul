/** 시안용 더미 데이터. 서버 연결 후에는 API 응답으로 대체된다. */
import { capture, type CaptureKind } from './captures';
import type { AiBadge, Comment, Division, Idea, RatingDist, SkillInfo, User, Work } from './types';

const DAY = 86_400_000;
const now = Date.now();
const ago = (days: number, hours = 0) => new Date(now - days * DAY - hours * 3_600_000).toISOString();

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayKeyOf = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * 등록일부터 오늘까지 날짜별 조회수와 별점을 만든다.
 * 최근 14일은 trend 를 따르고, 그 이전은 base 의 절반 안팎으로 흔들린다.
 */
function history(seed: number, age: number, base: number, trend: number, todayBoost: number, ratingCount: number, ratingAvg: number) {
  const r = rng(seed);
  const viewsByDay: Record<string, number> = {};
  let total = 0;
  for (let d = 0; d <= age; d++) {
    let v = d < 14 ? base * (1 + (trend * (7 - d)) / 7) * (0.75 + r() * 0.5) : base * 0.55 * (0.4 + r() * 1.2);
    if (d === 0) v *= todayBoost;
    const n = Math.max(0, Math.round(v));
    if (n > 0) {
      viewsByDay[dayKeyOf(now - d * DAY)] = n;
      total += n;
    }
  }
  const ratingsByDay: Record<string, [number, number]> = {};
  const ratingDist: RatingDist = [0, 0, 0, 0, 0];
  let ratingSum = 0;
  for (let i = 0; i < ratingCount; i++) {
    const d = Math.floor(Math.pow(r(), 1.4) * (age + 1)); // 최근 쪽에 조금 더 몰리게
    const score = Math.min(5, Math.max(1, Math.round(ratingAvg + (r() - 0.5) * 1.6)));
    const k = dayKeyOf(now - d * DAY);
    const [c, sum] = ratingsByDay[k] ?? [0, 0];
    ratingsByDay[k] = [c + 1, sum + score];
    ratingDist[score - 1] += 1; // 같은 점수로 세므로 개수·합이 ratingCount·ratingSum 과 정확히 맞는다
    ratingSum += score;
  }
  return { viewsByDay, total, ratingsByDay, ratingSum, ratingDist };
}

/**
 * 스킬 설치 수를 만든다: 최근 age 일 동안 하루 평균 perDay 명 안팎(사람당 하루 1회 기준 숫자).
 * 설치는 등록일부터 생기고 최근 쪽이 조금 더 많다.
 */
function installHistory(seed: number, age: number, perDay: number) {
  const r = rng(seed);
  const installsByDay: Record<string, number> = {};
  let total = 0;
  for (let d = 0; d <= age; d++) {
    const n = Math.max(0, Math.round(perDay * (d < 14 ? 1.2 : 0.7) * (0.3 + r() * 1.4)));
    if (n > 0) {
      installsByDay[dayKeyOf(now - d * DAY)] = n;
      total += n;
    }
  }
  return { installsByDay, total };
}

export const USERS: User[] = [
  { id: 'u1', name: '김하늘', team: '플랫폼개발팀' },
  { id: 'u2', name: '박서준', team: '주문개발팀' },
  { id: 'u3', name: '이도윤', team: '데이터팀' },
  { id: 'u4', name: '최지우', team: '인프라팀' },
  { id: 'u5', name: '정민재', team: 'QA팀' },
  { id: 'u6', name: '한소율', team: '프론트엔드팀' },
  { id: 'u7', name: '오태현', team: '보안팀' },
];

const body = (problem: string, how: string, result: string, extra = '') =>
  `## 어떤 문제가 있었나요\n\n${problem}\n\n## 무엇을 만들었나요\n\n${how}\n\n## 결과\n\n${result}\n${extra ? `\n${extra}\n` : ''}`;

interface Def {
  title: string;
  division: Division;
  types: string[];
  badge: AiBadge;
  tools: string[];
  prompts: string;
  author: string;
  age: number;
  hours?: number;
  base: number;
  trend: number;
  boost?: number;
  avg: number;
  count: number;
  gitlab?: string;
  zip?: { name: string; size: number };
  hue: number;
  caps: [string, CaptureKind][];
  body: string;
  ideaId?: number;
  /** 스킬(Claude Code 플러그인)으로도 설치할 수 있는 작업물 */
  skill?: SkillInfo;
  /** 스킬 설치 하루 평균(시드용) */
  installsPerDay?: number;
}

const DEFS: Def[] = [
  {
    title: '배포 체크리스트를 자동화해서 릴리스 준비 시간을 40분에서 5분으로 줄였어요',
    division: 'work',
    types: ['automation', 'infra'],
    badge: 'ai_assisted',
    tools: ['Claude', 'GitHub Copilot'],
    prompts:
      'GitLab 파이프라인 결과, 열린 MR, 마이그레이션 파일 변경 여부를 모아서 배포 전 체크리스트를 마크다운으로 만들어 주는 Python 스크립트를 작성해 줘. 실패 항목은 맨 위에 빨간 표시로.\n---\n이 스크립트를 슬랙 슬래시 커맨드로 호출할 수 있게 FastAPI 엔드포인트로 감싸 줘. 토큰은 환경 변수에서 읽어.',
    author: 'u4',
    age: 380,
    base: 52,
    trend: 0.2,
    avg: 4.7,
    count: 38,
    gitlab: 'https://gitlab.example.com/platform/release-checklist-bot',
    hue: 152,
    caps: [
      ['릴리스 체크리스트 - 대시보드', 'dash'],
      ['체크 항목 목록', 'table'],
      ['슬랙 명령 실행 로그', 'term'],
    ],
    body: body(
      '릴리스마다 파이프라인 상태, 미머지 MR, DB 마이그레이션 여부를 사람이 하나씩 확인했어요. 평균 40분이 걸렸고 가끔 빠뜨렸어요.',
      'GitLab API로 필요한 정보를 모아 체크리스트를 만들고, 슬랙에서 `/release-check 2.14.0` 한 줄로 실행하는 봇을 만들었어요.\n\n- 실패한 파이프라인, 승인 안 된 MR을 맨 위에 표시\n- 마이그레이션 파일이 있으면 DBA 확인 항목 자동 추가\n- 결과를 릴리스 노트 초안으로 내보내기',
      '릴리스 준비 시간이 **40분에서 5분**으로 줄었고, 지난 3개월 동안 체크 누락으로 인한 롤백이 0건이에요.',
      '```bash\n/release-check 2.14.0 --env prod\n```',
    ),
    ideaId: 3,
  },
  {
    title: '공통 날짜·금액 포맷 라이브러리 하나로 화면마다 다르던 포맷 버그를 없앴어요',
    division: 'work',
    types: ['library', 'module'],
    badge: 'ai_assisted',
    tools: ['ChatGPT'],
    prompts: '한국 원화, 달러, 엔화 금액을 천 단위 구분과 소수점 규칙에 맞게 포맷하는 TypeScript 함수와 경계값 테스트 케이스 30개를 만들어 줘.',
    author: 'u1',
    age: 210,
    base: 31,
    trend: 0,
    avg: 4.4,
    count: 27,
    gitlab: 'https://gitlab.example.com/common/format-kit',
    hue: 210,
    caps: [
      ['format-kit 문서', 'doc'],
      ['테스트 결과', 'term'],
    ],
    body: body(
      '화면마다 날짜와 금액을 각자 포맷해서 "1,000원", "1000 원", "₩1,000"이 섞여 있었어요.',
      '`formatMoney`, `formatDate`, `formatRelative` 세 함수만 제공하는 작은 라이브러리를 만들고 모든 화면에서 쓰도록 바꿨어요.',
      '포맷 관련 버그 리포트가 월 6건에서 0건이 됐어요.',
      "```ts\nformatMoney(12000, 'KRW'); // '12,000원'\nformatRelative(date);      // '3시간 전'\n```",
    ),
  },
  {
    title: '슬로우 쿼리를 매일 아침 요약해 주는 리포트로 DB 장애 대응이 2배 빨라졌어요',
    division: 'work',
    types: ['data-ai', 'infra', 'automation'],
    badge: 'ai_generated',
    tools: ['Claude'],
    prompts:
      'PostgreSQL pg_stat_statements 결과를 받아서, 어제보다 평균 실행 시간이 2배 이상 늘어난 쿼리만 골라 원인 추정과 인덱스 제안을 붙인 리포트를 만들어 줘.',
    author: 'u3',
    age: 16,
    base: 44,
    trend: 0.6,
    boost: 2.8,
    avg: 4.6,
    count: 22,
    zip: { name: 'slow-query-report-1.2.0.zip', size: 2_480_000 },
    hue: 28,
    caps: [
      ['슬로우 쿼리 일일 리포트', 'chart'],
      ['쿼리별 상세', 'table'],
    ],
    body: body(
      '장애가 나고 나서야 슬로우 쿼리 로그를 뒤졌어요.',
      '매일 오전 8시에 전날 대비 느려진 쿼리만 골라 요약하고, 인덱스 후보를 같이 보여 주는 리포트를 메일로 보내요.',
      '느려진 쿼리를 장애 전에 발견한 사례가 한 달에 4건이에요. 대응 시간이 평균 2배 빨라졌어요.',
    ),
  },
  {
    title: '신규 입사자 개발 환경 세팅을 스크립트 한 줄로 끝내게 만들었어요',
    division: 'work',
    types: ['docs', 'automation'],
    badge: 'ai_assisted',
    tools: ['Claude', 'Cursor'],
    prompts: 'Windows와 macOS에서 모두 동작하는 개발 환경 설치 스크립트를 만들어 줘. 이미 설치된 도구는 건너뛰고, 실패하면 어느 단계인지 알려 줘.',
    author: 'u6',
    age: 400,
    base: 22,
    trend: -0.1,
    avg: 4.8,
    count: 41,
    gitlab: 'https://gitlab.example.com/onboarding/dev-setup',
    hue: 265,
    caps: [
      ['설치 진행 화면', 'term'],
      ['온보딩 가이드', 'doc'],
    ],
    body: body(
      '신규 입사자가 위키 문서를 따라 반나절 동안 도구를 설치했어요.',
      '`setup.ps1` / `setup.sh` 하나로 JDK, Node, Docker, 사내 인증서까지 설치하는 스크립트와 짧은 가이드를 만들었어요.',
      '세팅 시간이 반나절에서 25분으로 줄었어요.',
    ),
  },
  {
    title: '주문 상태 전이를 상태 머신으로 다시 짜서 예외 케이스 버그를 0건으로 만들었어요',
    division: 'work',
    types: ['module'],
    badge: 'handmade',
    tools: [],
    prompts: '',
    author: 'u2',
    age: 150,
    base: 26,
    trend: -0.2,
    avg: 4.5,
    count: 19,
    gitlab: 'https://gitlab.example.com/order/order-state-machine',
    hue: 190,
    caps: [['상태 전이 다이어그램 문서', 'doc']],
    body: body(
      '주문 상태 변경 코드가 여러 서비스에 흩어져 있어서 "취소 후 배송 시작" 같은 버그가 났어요.',
      '허용된 전이만 정의한 상태 머신 모듈을 만들고 모든 상태 변경을 여기로 모았어요.',
      '배포 후 두 달간 상태 관련 버그 0건이에요.',
    ),
  },
  {
    title: 'GitLab MR 리뷰 요약 봇으로 리뷰 대기 시간이 절반으로 줄었어요',
    division: 'work',
    types: ['automation', 'data-ai', 'work-skill'],
    badge: 'ai_generated',
    tools: ['Claude'],
    prompts: 'MR diff를 받아서 변경 요약, 위험한 변경, 리뷰어가 먼저 볼 파일 3개를 뽑아 MR 댓글로 남기는 봇을 만들어 줘.',
    author: 'u2',
    age: 12,
    base: 64,
    trend: 0.3,
    avg: 4.3,
    count: 31,
    gitlab: 'https://gitlab.example.com/platform/mr-summary-bot',
    hue: 12,
    caps: [
      ['MR 요약 댓글', 'doc'],
      ['봇 처리 현황', 'dash'],
    ],
    body: body(
      '큰 MR은 리뷰어가 어디부터 봐야 할지 몰라 며칠씩 대기했어요.',
      'MR이 열리면 변경 요약과 먼저 볼 파일을 댓글로 남기는 봇을 만들었어요.',
      '리뷰 대기 시간이 평균 1.8일에서 0.9일로 줄었어요.',
    ),
    skill: {
      plugin: 'mr-summary',
      marketplace: 'https://codetteul.example.com/plugins/marketplace.json',
      version: '1.2.0',
      components: { skills: 1, commands: 1, agents: 0, hooks: false, mcp: false },
      usage: '/mr-summary 1234\n---\n이 MR에서 리뷰어가 먼저 볼 파일 3개를 골라 줘.',
    },
    installsPerDay: 4,
  },
  {
    title: '쿠버네티스 리소스 낭비를 찾는 대시보드로 월 비용을 18% 아꼈어요',
    division: 'work',
    types: ['infra', 'data-ai'],
    badge: 'ai_assisted',
    tools: ['ChatGPT', 'GitHub Copilot'],
    prompts: 'Prometheus 지표로 request 대비 실제 사용량이 30% 미만인 파드를 찾아 네임스페이스별로 묶어 주는 쿼리를 만들어 줘.',
    author: 'u4',
    age: 9,
    base: 38,
    trend: 0.4,
    boost: 2.2,
    avg: 4.2,
    count: 14,
    zip: { name: 'k8s-waste-dashboard.zip', size: 840_000 },
    hue: 220,
    caps: [
      ['네임스페이스별 낭비 리소스', 'dash'],
      ['월별 비용 추이', 'chart'],
    ],
    body: body(
      '파드마다 request를 넉넉하게 잡아서 노드가 계속 늘었어요.',
      '실제 사용량 대비 request가 과한 파드를 찾아 주는 Grafana 대시보드와 조정 가이드를 만들었어요.',
      '노드 4대를 줄여 월 비용이 18% 줄었어요.',
    ),
  },
  {
    title: '장애 보고서 초안을 AI가 쓰게 해서 작성 시간을 1시간 줄였어요',
    division: 'work',
    types: ['docs', 'data-ai'],
    badge: 'ai_generated',
    tools: ['Claude'],
    prompts: '장애 타임라인 로그와 슬랙 대화를 받아 사내 장애 보고서 양식(개요, 영향, 원인, 조치, 재발 방지)에 맞춘 초안을 써 줘. 추측은 [확인 필요]로 표시해.',
    author: 'u7',
    age: 0,
    hours: 5,
    base: 40,
    trend: 0,
    boost: 10,
    avg: 4.5,
    count: 4,
    gitlab: 'https://gitlab.example.com/sre/incident-report-draft',
    hue: 340,
    caps: [['보고서 초안 화면', 'doc']],
    body: body(
      '장애가 끝나고 보고서를 쓰는 데 1시간 넘게 걸렸어요.',
      '타임라인과 대화 기록을 넣으면 양식에 맞춘 초안을 만들어 주는 도구예요. 추측한 부분은 따로 표시해요.',
      '보고서 작성 시간이 평균 1시간 10분에서 10분으로 줄었어요.',
    ),
  },
  {
    title: '점심 메뉴 추천기로 팀 점심 고민 시간을 없앴어요',
    division: 'nonwork',
    types: ['side', 'fun'],
    badge: 'ai_generated',
    tools: ['Claude'],
    prompts: '최근 2주 먹은 메뉴와 날씨, 인원수를 고려해 회사 근처 식당 3곳을 추천하는 웹 앱을 만들어 줘.',
    author: 'u6',
    age: 95,
    base: 48,
    trend: -0.3,
    avg: 4.1,
    count: 36,
    gitlab: 'https://gitlab.example.com/fun/lunch-picker',
    hue: 45,
    caps: [
      ['오늘의 추천', 'dash'],
      ['식당 목록', 'table'],
    ],
    body: body(
      '매일 11시 50분마다 "뭐 먹지"로 10분을 썼어요.',
      '최근에 먹은 메뉴를 피해서 근처 식당 3곳을 추천하는 작은 웹 앱이에요.',
      '팀원 9명이 매일 써요.',
    ),
  },
  {
    title: '터미널에서 Jira 이슈를 바로 처리하는 CLI로 컨텍스트 전환을 줄였어요',
    division: 'nonwork',
    types: ['productivity', 'side'],
    badge: 'ai_assisted',
    tools: ['Claude', 'Cursor'],
    prompts: 'Rust로 Jira REST API를 호출해 내 이슈 목록, 상태 변경, 작업 로그 기록을 하는 CLI를 만들어 줘. 토큰은 OS 키체인에 저장해.',
    author: 'u1',
    age: 11,
    base: 30,
    trend: 0.5,
    boost: 2.6,
    avg: 4.6,
    count: 12,
    gitlab: 'https://gitlab.example.com/kim/jira-cli',
    hue: 160,
    caps: [
      ['jira-cli 실행 화면', 'term'],
      ['이슈 목록', 'table'],
    ],
    body: body(
      '이슈 상태 하나 바꾸려고 브라우저를 열고 로그인하는 게 번거로웠어요.',
      '`jira ls`, `jira mv PROJ-123 done`, `jira log 1h` 세 명령으로 대부분을 처리하는 CLI예요.',
      '하루에 브라우저 전환이 20번쯤 줄었어요.',
      '```bash\njira ls --mine\njira mv PROJ-123 done\n```',
    ),
  },
  {
    title: 'Rust 소유권 개념을 퀴즈 30문제로 정리해서 스터디 진도가 빨라졌어요',
    division: 'nonwork',
    types: ['study'],
    badge: 'ai_assisted',
    tools: ['ChatGPT'],
    prompts: 'Rust 소유권, 빌림, 라이프타임을 단계별로 익힐 수 있게 코드 예제가 있는 객관식 퀴즈 30문제와 해설을 만들어 줘.',
    author: 'u5',
    age: 60,
    base: 20,
    trend: 0,
    avg: 4.4,
    count: 17,
    zip: { name: 'rust-ownership-quiz.zip', size: 120_000 },
    hue: 18,
    caps: [['퀴즈 화면', 'doc']],
    body: body(
      '스터디에서 소유권 챕터만 3주째 머물렀어요.',
      '단계별 퀴즈 30문제와 해설을 만들어 스터디 전에 풀고 오게 했어요.',
      '소유권 챕터를 1주 만에 끝냈어요.',
    ),
  },
  {
    title: '프롬프트 하나로 SQL을 설명하게 해 봤더니 정확도가 85%였어요',
    division: 'nonwork',
    types: ['ai-lab', 'study'],
    badge: 'ai_generated',
    tools: ['Claude', 'Gemini'],
    prompts: '아래 SQL이 무엇을 조회하는지 업무 용어로 2문장 이내로 설명해 줘. 테이블 이름에서 업무 의미를 추측할 때는 추측이라고 밝혀.',
    author: 'u3',
    age: 2,
    base: 34,
    trend: 0,
    avg: 4.0,
    count: 6,
    gitlab: 'https://gitlab.example.com/lab/sql-explainer-eval',
    hue: 290,
    caps: [
      ['모델별 정확도 비교', 'chart'],
      ['평가 데이터셋', 'table'],
    ],
    body: body(
      '레거시 SQL의 의도를 파악하는 데 시간이 오래 걸렸어요.',
      '실제 쿼리 100개로 AI 설명의 정확도를 평가했어요.',
      '정확도 85%. 서브쿼리가 3단계 이상이면 정확도가 크게 떨어졌어요.',
    ),
  },
  {
    title: '팀 회고용 미니게임을 주말 이틀 만에 만들었어요',
    division: 'nonwork',
    types: ['fun', 'side'],
    badge: 'ai_generated',
    tools: ['Claude'],
    prompts: '팀원이 한 문장씩 회고를 적으면 카드로 뒤집어 맞히는 브라우저 게임을 만들어 줘. 모바일에서도 되게.',
    author: 'u5',
    age: 0,
    hours: 2,
    base: 30,
    trend: 0,
    avg: 0,
    count: 0,
    zip: { name: 'retro-card-game.zip', size: 3_100_000 },
    hue: 120,
    caps: [['게임 화면', 'dash']],
    body: body(
      '회고 시간이 늘 조용했어요.',
      '익명 회고 문장을 카드로 뒤집으며 누가 썼는지 맞히는 게임이에요.',
      '첫 회고에서 의견이 평소의 3배쯤 나왔어요.',
    ),
  },
  {
    title: '코드 리뷰 체크리스트 VS Code 확장으로 반복 지적이 줄었어요',
    division: 'nonwork',
    types: ['productivity', 'nonwork-skill'],
    badge: 'handmade',
    tools: [],
    prompts: '',
    author: 'u6',
    age: 300,
    base: 18,
    trend: -0.2,
    avg: 4.2,
    count: 21,
    gitlab: 'https://gitlab.example.com/fe/review-checklist-vscode',
    hue: 200,
    caps: [['확장 사이드바', 'doc']],
    body: body(
      '리뷰에서 같은 지적이 반복됐어요.',
      'MR 올리기 전에 팀 체크리스트를 확인하는 VS Code 확장이에요.',
      '반복 지적 댓글이 40% 줄었어요.',
    ),
    skill: {
      plugin: 'review-checklist',
      marketplace: 'https://codetteul.example.com/plugins/marketplace.json',
      version: '0.4.1',
      components: { skills: 2, commands: 0, agents: 0, hooks: false, mcp: false },
      usage: '올리기 전에 팀 리뷰 체크리스트로 이 변경을 확인해 줘.',
    },
    installsPerDay: 1,
  },
  {
    title: '사내 API 응답 캐시 모듈로 평균 응답 시간을 320ms에서 90ms로 줄였어요',
    division: 'work',
    types: ['module', 'library'],
    badge: 'ai_assisted',
    tools: ['GitHub Copilot'],
    prompts: 'Spring Boot에서 어노테이션 하나로 Redis 캐시와 캐시 무효화 이벤트를 처리하는 모듈 구조를 제안해 줘.',
    author: 'u2',
    age: 4,
    base: 46,
    trend: 0.2,
    avg: 4.6,
    count: 9,
    gitlab: 'https://gitlab.example.com/common/api-cache',
    hue: 0,
    caps: [
      ['응답 시간 추이', 'chart'],
      ['캐시 적중률', 'dash'],
    ],
    body: body(
      '조회 API가 매번 DB를 읽어서 피크 시간에 느렸어요.',
      '`@CachedApi` 어노테이션 하나로 캐시와 무효화를 처리하는 모듈이에요.',
      '평균 응답 시간이 320ms에서 90ms로 줄었어요.',
    ),
  },
];

function buildWorks(): Work[] {
  return DEFS.map((d, i) => {
    const id = i + 1;
    const h = history(id * 7919, d.age, d.base, d.trend, d.boost ?? 1, d.count, d.avg);
    return {
      id,
      title: d.title,
      bodyMd: d.body,
      division: d.division,
      types: d.types,
      primaryType: d.types[0],
      aiBadge: d.badge,
      gitlabUrl: d.gitlab,
      zip: d.zip,
      aiTools: d.tools,
      prompts: d.prompts,
      authorId: d.author,
      createdAt: ago(d.age, d.hours ?? 3),
      images: d.caps.map(([label, kind]) => capture(label, d.hue, kind)),
      viewsByDay: h.viewsByDay,
      ratingsByDay: h.ratingsByDay,
      viewsTotal: h.total,
      ratingSum: h.ratingSum,
      ratingCount: d.count,
      ratingDist: h.ratingDist,
      ideaId: d.ideaId,
      ...(d.skill ? { skill: d.skill, ...installSeed(id, d) } : {}),
    };
  });
}

function installSeed(id: number, d: Def): Pick<Work, 'installsTotal' | 'installsByDay'> {
  const h = installHistory(id * 104729, d.age, d.installsPerDay ?? 1);
  return { installsTotal: h.total, installsByDay: h.installsByDay };
}

function buildIdeas(): Idea[] {
  return [
    {
      id: 1,
      kind: 'propose',
      title: '회의록을 붙여 넣으면 담당자별 액션 아이템으로 바꿔 주는 도구',
      bodyMd:
        '회의가 끝나면 누가 무엇을 언제까지 하기로 했는지 정리하는 데 시간이 걸려요.\n\n- 회의록 텍스트를 붙여 넣으면\n- 담당자, 할 일, 기한을 뽑아서\n- Jira 이슈로 바로 만들 수 있으면 좋겠어요.',
      division: 'work',
      authorId: 'u5',
      createdAt: ago(6),
      seedEmpathy: 24,
      empathizers: [],
      builders: ['u3'],
      statusChangedAt: ago(2, 4),
    },
    {
      id: 2,
      kind: 'request',
      title: '사내 API 목록을 한곳에서 검색하는 포털',
      bodyMd: '팀마다 API 문서 위치가 달라서 찾기 어려워요. Swagger 주소를 모아서 검색되는 포털이 있으면 좋겠어요.',
      division: 'work',
      authorId: 'u6',
      createdAt: ago(3),
      seedEmpathy: 18,
      empathizers: [],
      builders: [],
      // 시안용: 이미 있는 도구를 알려 준 댓글(id 901)을 해결 답변으로 골라 둠
      answer: { commentId: 901, at: ago(1, 2), by: 'u6' },
    },
    {
      id: 3,
      kind: 'propose',
      title: '배포 전 확인할 것들을 자동으로 모아 주는 체크리스트',
      bodyMd: '릴리스 때마다 파이프라인, MR, 마이그레이션을 사람이 확인해요. 자동으로 모아 주면 좋겠어요.',
      division: 'work',
      authorId: 'u2',
      createdAt: ago(400),
      seedEmpathy: 31,
      empathizers: [],
      builders: ['u4'],
      workId: 1,
      statusChangedAt: ago(380),
    },
    {
      id: 4,
      kind: 'propose',
      title: '퇴근 전에 오늘 한 일을 커밋과 이슈에서 자동으로 정리',
      bodyMd: '주간 보고를 쓸 때마다 기억을 더듬어요. 커밋 메시지, 처리한 이슈, 리뷰한 MR을 하루 단위로 정리해 주면 좋겠어요.',
      division: 'nonwork',
      authorId: 'u1',
      createdAt: ago(1),
      seedEmpathy: 12,
      empathizers: [],
      builders: [],
    },
    {
      id: 5,
      kind: 'request',
      title: '개인정보 없는 테스트 데이터 생성기',
      bodyMd: '운영 데이터를 복사해서 테스트하면 안 되니까, 스키마만 넣으면 그럴듯한 더미 데이터를 만들어 주는 도구가 필요해요.',
      division: 'work',
      authorId: 'u7',
      createdAt: ago(9),
      seedEmpathy: 9,
      empathizers: [],
      builders: ['u5', 'u6'],
      statusChangedAt: ago(7),
    },
    {
      id: 6,
      kind: 'propose',
      title: '팀별 기술 부채 지도',
      bodyMd: 'TODO 주석, 오래된 의존성, 테스트 없는 모듈을 모아서 팀별로 보여 주면 우선순위 정하기가 쉬울 것 같아요.',
      authorId: 'u4',
      createdAt: ago(14),
      seedEmpathy: 6,
      empathizers: [],
      builders: [],
    },
    {
      // 시안용: 1번과 같은 내용이라 관리자가 1번으로 합친 글. 시드 공감 4개는 1번의 24개 안에 이미 더해져 있다(되돌리면 1번은 20개)
      id: 7,
      kind: 'propose',
      title: '회의 끝나고 할 일 정리해 주는 봇',
      bodyMd: '회의록에서 누가 뭘 하기로 했는지 뽑아서 메신저로 알려 주면 좋겠어요.',
      division: 'work',
      authorId: 'u6',
      createdAt: ago(4),
      seedEmpathy: 4,
      empathizers: [],
      builders: [],
      merge: { into: 1, at: ago(2), by: 'u7', addedEmpathizers: [], addedSeed: 4 },
    },
  ];
}

function buildComments(): Comment[] {
  let id = 1;
  const c = (target: 'work' | 'idea', targetId: number, authorId: string, body: string, days: number, hours = 0): Comment => ({
    id: id++,
    target,
    targetId,
    authorId,
    body,
    createdAt: ago(days, hours),
  });
  return [
    c('work', 1, 'u2', '저희 팀도 바로 붙여 봤어요. 마이그레이션 감지 기능이 특히 좋네요.', 18),
    c('work', 1, 'u6', 'GitLab 토큰 권한은 어디까지 필요한가요?', 10),
    c('work', 1, 'u4', 'read_api 권한만 있으면 돼요. README에 정리해 뒀어요.', 10, -2),
    c('work', 3, 'u4', '인덱스 제안까지 붙어 있어서 DBA 분들이 좋아하세요.', 5),
    c('work', 6, 'u3', '요약이 길어질 때는 접어서 보여 주면 더 좋을 것 같아요.', 3),
    c('work', 10, 'u5', '토큰을 키체인에 저장하는 부분 참고했어요.', 2),
    c('idea', 1, 'u2', '저도 매주 회의록 정리에 30분 넘게 써요. 꼭 있었으면 해요.', 5),
    c('idea', 1, 'u3', '프로토타입 만들어 보고 있어요. 다음 주에 공유할게요.', 2),
    c('idea', 5, 'u1', '스키마에서 컬럼 이름 보고 형식 추측해 주면 좋겠네요.', 4),
    c('idea', 2, 'u3', '저희 팀은 위키에 표로 모아 두고 있어요. 검색은 안 돼서 불편하긴 해요.', 2, 6),
    // 시안용: 2번 아이디어의 해결 답변(id 고정 — 아이디어 2번 answer.commentId 와 맞춘다)
    {
      id: 901,
      target: 'idea',
      targetId: 2,
      authorId: 'u4',
      body: '이미 있어요! 인프라팀이 운영하는 API 카탈로그에 Swagger 주소를 등록하면 팀 상관없이 검색돼요. https://api-catalog.example.com',
      createdAt: ago(2, 3),
    },
    c('idea', 7, 'u3', '1번 아이디어랑 거의 같은 내용 같아요.', 3),
  ];
}

export function seedData() {
  return {
    users: USERS,
    works: buildWorks(),
    ideas: buildIdeas(),
    comments: buildComments(),
  };
}
