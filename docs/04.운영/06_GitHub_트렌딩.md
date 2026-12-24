# 06. GitHub 트렌딩 게시판

GitHub 에서 하루 동안 스타를 많이 받은 저장소를 "GitHub" 게시판(`/github`)에 보여 줍니다. 사내 글이 적을 때도 매일 새 내용이 보이게 하려는 것입니다. 2026-12-24 기준입니다.

> 코드뜰은 GitHub 을 직접 읽지 않습니다. 밖에서 모아 정리한 **RSS 피드 하나**를 주기적으로 받아 자기 DB 에 넣습니다.

## 1. 흐름

```
my-community (수집·AI 한국어 정리)
   └─ /feed/<토큰>/trending.xml        RSS 2.0 + gt:* 추가 요소
        └─ 코드뜰 서버 (server/src/github.rs)   refresh_minutes 마다 받음
             └─ 표 github_trending (날짜 × 저장소)
                  └─ GET /api/github-trending → 화면 /github
```

- 보내는 쪽: my-community 의 `server/modules/feeds` (피드 종류 `trending`). 그쪽 문서 `docs/04.운영/01.개발-규칙.md` 6절에 요소 표가 있습니다.
- 코드뜰은 받은 값을 그대로 쌓습니다. 피드에는 최근 7일만 들어 있지만 DB 에는 지난 날짜가 계속 남습니다.
- 피드를 받지 못해도 화면은 마지막으로 받은 기록을 보여 줍니다.

## 2. 설정

설정은 두 겹입니다.

1. **관리자 화면** `/admin/github` (계정 메뉴 > GitHub 트렌딩 설정): 켜고 끄기, 피드 주소, 다시 받는 간격을 바꿉니다. 저장하면 서버를 다시 켜지 않아도 바로 반영되고, 켜져 있으면 곧바로 한 번 받아 옵니다.
2. **설정 파일**(아래 표): 기본값입니다. 관리자 화면에서 저장한 값이 있으면 그 값이 먼저 적용됩니다.

- 관리자 화면에서 저장한 값은 표 `app_settings` 에 들어갑니다(`github_trending.enabled`, `github_trending.feed_url`, `github_trending.refresh_minutes`). 누가 언제 바꿨는지(`updated_by`, `updated_at`)도 남습니다.
- 주소는 저장한 뒤 화면에 **가려서만** 보입니다(호스트와 마지막 조각만, 예: `https://host/…/trending.xml`). 전체 주소를 돌려주는 API 는 없습니다. 주소 칸을 비우고 저장하면 지금 주소를 그대로 둡니다.
- [설정 파일 값으로 되돌리기]는 `app_settings` 의 세 줄을 지웁니다.
- 화면 아래 "마지막으로 받은 결과"에 받은 줄 수나 실패한 이유가 보입니다(서버를 다시 켜면 비워짐).
- `timeout_seconds` 는 설정 파일에서만 바꿉니다.
- 관리자는 서버가 받아 올 주소를 정할 수 있습니다. 서버는 그 주소의 내용을 화면에 돌려주지 않고(받은 줄 수와 실패 이유만), 넘김(3xx)은 따라가지 않습니다.

| 설정 키 | 기본값 | 설명 |
|---|---|---|
| `github_trending.enabled` | `false` | `true` 면 메뉴에 GitHub 가 보이고 피드를 주기적으로 받습니다 |
| `github_trending.feed_url` | (없음) | RSS 주소. **비밀값**입니다(주소 속 토큰이 열쇠). `application-local.yml` 이나 `GITHUB_TRENDING_FEED_URL` 환경변수로만 넣습니다 |
| `github_trending.refresh_minutes` | `60` | 다시 받는 간격(분), 5~1440 |
| `github_trending.timeout_seconds` | `20` | 피드 응답을 기다리는 시간(초), 1~120 |

```yaml
# server/config/application-local.yml
github_trending:
  enabled: true
  feed_url: "https://<my-community 주소>/feed/<토큰>/trending.xml"
```

- 주소는 my-community 의 **설정 > RSS** 에서 발급합니다(관리자 계정). 주소는 발급한 그때만 보이므로 바로 옮겨 적습니다. 다시 발급하면 예전 주소는 바로 막힙니다.
- 설정 파일에서 `enabled: true` 인데 `feed_url` 이 없으면 서버가 시작하지 않고 알려 줍니다. 관리자 화면에서는 주소 없이 켤 수 없습니다("켜려면 피드 주소를 넣어 주세요.").
- 코드뜰 서버가 피드 주소에 닿아야 합니다. 닿지 않는 망이면 닿는 곳에 피드를 옮겨 두고 그 주소를 넣습니다(형식만 같으면 됩니다).
- 주소는 로그에 찍지 않습니다. 실패 로그에는 이유만 남습니다(`GitHub 트렌딩 받기 실패: …`).
- 다른 주소로 넘기는 응답(3xx)은 따라가지 않습니다. 토큰이 든 주소가 다른 곳으로 가지 않게 하기 위해서입니다.

## 3. 피드 형식

RSS 2.0 의 `<item>` 하나가 "날짜 × 저장소" 한 줄입니다. 코드뜰은 아래 추가 요소만 읽습니다. 이름공간은 `xmlns:gt="urn:my-community:github-trending"` 입니다.

| 요소 | 필수 | 값 | 받을 때 |
|---|---|---|---|
| `gt:date` | 예 | 한국 날짜 `YYYY-MM-DD` | 달력에 없는 날짜는 그 글을 건너뜀 |
| `gt:fullName` | 예 | `owner/name` | GitHub 이름 규칙(영문·숫자·`-`·`.`·`_`)이 아니면 건너뜀. 주소는 이 값으로 만듦 |
| `gt:rank` | 예 | 그날 받은 스타 순위(1부터) | 1 미만이면 건너뜀 |
| `gt:githubRank` | | GitHub 화면 순서 | |
| `gt:description` | | 원문 설명 | 1000자까지 |
| `gt:language` · `gt:languageColor` | | 언어 · 색(`#rrggbb`) | 색 형식이 아니면 버림 |
| `gt:stars` · `gt:forks` · `gt:starsGained` | | 전체 스타 · 포크 · 그날 받은 스타 | 없으면 0 |
| `gt:theme` (여러 개) | | 분야 이름 | 12개, 이름 40자까지 |
| `gt:summary` | | 한국어 한 줄 요약 | 300자까지 |
| `gt:analysis` · `gt:analysisBasis` | | 한국어 정리 전문(마크다운) · 기준 | 20,000자 · 100자까지 |

- 같은 날짜의 같은 저장소가 두 번 있으면 첫 줄만 씁니다.
- 한 번에 2,000줄, 8MB 까지 받습니다. DTD 가 든 XML 은 받지 않습니다.
- `<title>`, `<description>` 같은 RSS 기본 요소는 사람이 RSS 리더로 볼 때 쓰는 것이고 코드뜰은 읽지 않습니다.

## 4. 저장

- 표 `github_trending`, 키는 `(trend_date, repo_key)`. `repo_key` 는 소문자 `owner/name` 입니다. 스키마는 `server/db/<provider>/0010_github_trending_ddl.sql`.
- 같은 날 다시 받으면 그 줄을 덮어씁니다(순위·스타·정리 글이 하루 동안 바뀜).
- `themes` 는 분야 이름의 JSON 배열 문자열입니다(모든 provider 에서 글자).
- `fetched_at` 은 마지막으로 받은 시각(UTC 초)입니다.
- 사내 작업물 랭킹(`ranking`)과는 섞지 않습니다.

## 5. API

| 주소 | 누가 | 내용 |
|---|---|---|
| `GET /api/github-trending?date=YYYY-MM-DD` | 로그인한 누구나 | 그 날짜의 목록. `date` 가 없으면 기록이 있는 가장 최근 날짜 |
| `POST /api/admin/github-trending/refresh` | 관리자 | 주기를 기다리지 않고 지금 받음 → `{ "count": 줄 수 }` |
| `GET /api/settings` | 누구나 | `githubTrending`: 켜져 있는지(메뉴 표시용) |
| `GET /api/admin/github-trending/settings` | 관리자 | 지금 설정: `enabled`, `feedUrl`(가린 주소), `refreshMinutes`, `overridden`(관리자 화면에서 저장한 값이 있는지), `last`(마지막으로 받은 결과) |
| `PUT /api/admin/github-trending/settings` | 관리자 | `{ enabled, refreshMinutes, feedUrl? }` 저장하고 바로 적용. `feedUrl` 이 없거나 비면 주소는 그대로 |
| `DELETE /api/admin/github-trending/settings` | 관리자 | 저장한 값을 지우고 설정 파일 값으로 |

- 목록 응답: `enabled`, `date`, `prevDate`(순위 변동을 비교한 날짜 = 기록이 있는 바로 앞 날짜), `dates`(최근 60개), `fetchedAt`, `repos[]`.
- `repos[]`: `rank`, `prevRank`(앞 날짜에 없었으면 `null` = 신규), `days`(그 날짜까지 트렌딩에 오른 날 수), `fullName`, `url`, `description`, `language`, `languageColor`, `stars`, `forks`, `starsGained`, `themes[]`, `summary`, `analysis`, `analysisBasis`.
- 지금 받기가 실패하면 424 와 안내 글을 돌려주고, 이유는 설정 화면의 "마지막으로 받은 결과"와 서버 로그에 남깁니다. 꺼져 있으면 409 입니다.
- 설정 저장: 주소가 `http(s)://` 가 아니거나 간격이 5~1440분을 벗어나면 400 입니다.

## 6. 확인 방법

```bash
cargo test --manifest-path server/Cargo.toml github     # 피드 읽기·저장·조회
```

- 서버를 켜면 로그에 `GitHub 트렌딩: N줄 받음` 이 찍힙니다.
- 개발용으로는 받아 둔 피드 파일을 `python3 -m http.server` 로 내주고 그 주소를 `feed_url` 에 넣으면 됩니다.

## 7. 아직 없는 것

- 저장소별 댓글·별점("사내에서 써 봤어요"), 작업물과의 연결.
- 주간·월간 트렌딩(피드는 일일 기록만 줍니다).
- 서버형 DB(postgres 등) 연결 코드. `0010`, `0011` 은 DuckDB 에서만 실행해 봤습니다(01_DB_provider.md 9절).
