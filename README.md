# 코드뜰 (codetteul)

AI와 함께 만든 작업물을 공유하는 사내 개발자 커뮤니티.

- 로그인과 사용자 관리는 Rust(Axum) 서버와 DuckDB 파일을 사용합니다.
- 작업물, 아이디어, 댓글, 별점은 웹 시안 데이터입니다. 새로고침하면 변경 사항이 초기화됩니다.
- 임시 저장은 브라우저 localStorage에서 계정별로 구분합니다. 이전 시안의 공용 임시 저장은 그대로 보존하고 계정에 자동 연결하지 않습니다.

## 로컬 실행

저장소 루트에서 실행합니다. Rust, Node.js와 npm이 필요합니다. 최초 빌드 시 DuckDB 라이브러리를 내려받습니다.

1. `.env.example`을 루트의 `.env`로 복사합니다. `.env`에는 비밀값만 둡니다. 나머지 설정은 `server/config/application.yml`에 있습니다([설정](#설정) 참고).
2. `JWT_SECRET`에 32바이트 이상의 무작위 키를, `INITIAL_ADMIN_PASSWORD`에 초기 관리자 비밀번호(8~128자)를 입력합니다. 두 값은 서로 다르게 정합니다. PowerShell 7에서 `[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`로 값을 생성할 수 있습니다.
3. 첫 번째 터미널에서 `cargo run --manifest-path server/Cargo.toml`을 실행합니다. 기본 주소는 `127.0.0.1:8080`입니다. 설정이 잘못되면 어느 항목이 문제인지 알려 주고 시작하지 않습니다. DB 파일이 없으면 생성하며, 기존 DuckDB에는 계정 관리 스키마를 추가합니다. 사용자가 0명일 때만 `admin` 계정을 생성합니다. 이후에는 `.env`에서 초기 비밀번호를 지워도 됩니다.
4. 두 번째 터미널에서 `cd web`, `npm ci`, `npm run dev`를 차례로 실행합니다.
5. [로그인](http://localhost:5180/login)에서 `admin`으로 로그인한 뒤 오른쪽 상단 계정 메뉴에서 [사용자 관리](http://localhost:5180/admin/users)를 엽니다.

## 설정

Spring Boot의 `application.yml`과 같은 방식입니다. 서버는 시작할 때 아래 순서로 설정을 겹쳐 읽습니다. 뒤에 오는 값이 앞의 값을 덮어씁니다.

1. `server/config/application.yml`: 공통 기본값 (필수)
2. `server/config/application-<프로필>.yml`: 프로필별 값. 프로필은 `CODETTEUL_PROFILE`로 정하며 기본값은 `dev`입니다. 운영은 `prod`입니다.
3. 비밀값 환경변수: `JWT_SECRET`, `INITIAL_ADMIN_PASSWORD`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `DATABASE_PASSWORD`. `.env`에 둡니다. YAML에는 쓰지 않습니다.
4. `CODETTEUL_<섹션>__<키>` 환경변수: 어떤 항목이든 덮어씁니다. 예: `CODETTEUL_SERVER__BIND_ADDR=0.0.0.0:8080`, `CODETTEUL_MAIL__SMTP__PORT=465`

| 항목 | 기본값 | 설명 |
|---|---|---|
| `server.bind_addr` | `127.0.0.1:8080` | 서버 주소 |
| `server.cookie_secure` | `false` (prod는 `true`) | HTTPS로 서비스할 때 `true` |
| `server.public_url` | `http://127.0.0.1:5180` (prod는 필수 입력) | 사용자가 접속하는 주소(끝에 `/` 없이). 스킬 설치 목록의 ZIP 주소에 들어갑니다. Claude Code는 https이고 127.0.0.1이 아닌 주소에서만 ZIP을 설치합니다 |
| `server.max_json_kb` | `8` | JSON 요청 본문 최대 크기(KB) |
| `database.provider` | `duckdb` | DB 종류: `duckdb`, `postgres`, `mysql`, `mssql`, `oracle`. 지금 연결 코드가 있는 것은 `duckdb`뿐이며, 다른 값을 고르면 서버가 시작하지 않고 알려 줍니다 |
| `database.duckdb_path` | `data/codetteul.duckdb` | `duckdb`의 DB 파일. 상대 경로는 실행 폴더(저장소 루트) 기준 |
| `database.url`, `database.username` | 없음 | 서버형 DB 접속 주소와 계정. provider별 주소 예는 `application.yml` 주석에 있습니다. 비밀번호는 `.env`의 `DATABASE_PASSWORD` |
| `database.max_connections`, `database.connect_timeout_seconds` | `10`, `5` | 서버형 DB 연결 풀 크기와 연결 대기 시간(초) |
| `auth.session_hours` | `8` | 로그인 유지 시간 |
| `mail.mode` | `local` (prod는 `smtp`) | `local`, `postfix`, `smtp` |
| `mail.from` | 없음 | 보내는 주소. `postfix`, `smtp`에서 필수 |
| `mail.outbox` | `data/mail` | `local` 모드에서 `.eml`을 저장할 폴더 |
| `mail.timeout_seconds` | `15` | `postfix`, `smtp` 응답 대기 시간(초) |
| `mail.code.expire_minutes` | `10` | 인증번호 유효 시간(분) |
| `mail.code.max_attempts` | `5` | 인증번호를 틀릴 수 있는 횟수 |
| `mail.code.resend_seconds` | `60` | 같은 주소로 다시 받을 수 있는 간격(초) |
| `mail.code.burst_limit` | `30` | `resend_seconds` 동안 서버 전체가 보낼 수 있는 메일 수 |
| `mail.smtp.host`, `mail.smtp.port` | 없음, `587` | 외부 SMTP 서버. 465는 TLS, 그 밖은 STARTTLS |
| `plugins.dir` | `data/plugins` | 스킬 패키지(ZIP) 보관 폴더 |
| `plugins.marketplace_name` | `codetteul` | Claude Code 설치 목록 이름(`<스킬>@codetteul`). 영문 소문자·숫자·하이픈 |
| `plugins.max_zip_mb` | `50` | 올릴 수 있는 스킬 ZIP 크기(MB) |
| `plugins.max_unpacked_mb` | `200` | 압축을 푼 전체 크기(MB). 압축 폭탄 방지 |
| `plugins.max_entries` | `3000` | ZIP 안 파일 수 |

- YAML에 없는 항목 이름을 쓰거나 값 형식이 틀리면 서버가 시작하지 않습니다. 오타를 바로 찾을 수 있습니다.
- 설정 폴더를 옮겼다면 `CODETTEUL_CONFIG_DIR`로 지정합니다.
- 설정을 바꾼 뒤에는 Rust 서버를 다시 시작합니다.
- 화면 안내 문구(인증번호 유효 시간, 재발송 대기, 스킬 ZIP 크기)는 `GET /api/settings`로 서버 설정을 읽어 맞춥니다.

## 계정 관리

- 로그인 화면에서 [회원가입](http://localhost:5180/signup)을 선택하면 이메일 인증 후 일반 사용자로 가입합니다. 가입 후 로그인 화면에서 비밀번호를 입력하면 됩니다.

- 우측 상단 계정 메뉴의 **내 정보 설정**에서 이름과 팀을 수정할 수 있습니다. 비밀번호 변경 시 현재 비밀번호를 확인하고 다른 기기의 세션을 종료합니다.
- 관리자가 계정을 추가하고 이름, 팀, 권한, 상태와 비밀번호를 변경합니다. 아이디는 생성 후 고정됩니다.
- 내 계정은 비활성화하거나 관리자 권한을 해제할 수 없습니다. 관리자가 다른 계정을 비활성화하거나 비밀번호를 재설정하면 대상 계정의 모든 세션이 종료됩니다.
- 비밀번호는 Argon2id로 해시합니다. 로그인은 8시간 동안 유지되며 JWT를 HttpOnly 쿠키에 담습니다. 유지 시간은 `auth.session_hours`로 바꿉니다. HTTPS 환경에서는 `server.cookie_secure: true`를 설정합니다(`prod` 프로필 기본값).

## 분류 관리

- 업무용·비업무용 2개 구분은 고정이고, 그 아래 유형을 관리자가 [분류 관리](http://localhost:5180/admin/categories)에서 추가, 이름 변경, 순서 변경, 숨김 처리합니다.
- 기본 분류는 처음 설치할 때 `server/db/duckdb/0005_categories_dml.sql`(DML)이 넣습니다. 표 구조는 `0004_categories_ddl.sql`(DDL)에 있습니다. 두 파일은 서버를 시작할 때마다 실행되지만, 분류가 하나라도 있으면 기본값을 다시 넣지 않으므로 관리자가 바꾼 내용은 유지됩니다.
- 코드는 주소(`/work/<코드>`)와 랭킹 기준에 쓰이므로 만든 뒤 바꿀 수 없습니다. 분류는 삭제하지 않고 숨깁니다. 구분마다 보이는 분류가 하나 이상 있어야 합니다.
- 이미 쓰던 DB에 기본 분류를 더할 때는 `0006_skill_categories_dml.sql`처럼 새 DML 파일을 만들고, 코드가 없을 때만 넣습니다. 같은 분류를 `0005`의 기본 목록에도 추가해 새로 설치할 때도 들어가게 합니다.

## 검색

- 상단 바 검색창(키보드 `/`)이나 모바일의 돋보기 버튼으로 [검색](http://localhost:5180/search)을 엽니다. 결과는 작업물과 아이디어 탭으로 나뉩니다.
- 제목, 본문, 유형, AI 배지, AI 도구, 프롬프트, 작성자 이름·팀에서 찾습니다. 띄어쓰기로 나눈 단어가 모두 들어 있는 글만 보이고, 제목에 들어 있는 글이 먼저 나옵니다.
- 지금은 브라우저 안의 시안 데이터를 찾습니다. 규칙은 `web/src/lib/search.ts`에 있으며, 서버 연결 단계에서 SQL로 옮깁니다.

## 이메일 인증

- 회원가입은 이메일 인증이 필수입니다. 기존 계정과 관리자가 만든 계정은 로그인 후 **내 정보 설정**에서 등록할 수 있습니다. 새 주소를 인증하기 전까지 기존 주소를 유지합니다.
- 인증번호는 6자리이며 10분 동안 유효합니다. 재발송 간격은 1분이고 입력은 5회까지 가능합니다(`mail.code.*`로 변경). 서버를 재시작하면 다시 받아야 합니다.
- 개발(`dev` 프로필)은 `mail.mode: local`입니다. 실제로 발송하지 않고 `data/mail`에 저장된 최신 `.eml`을 열어 확인합니다. 파일 접근자가 인증번호를 읽을 수 있으므로 운영 환경에서는 사용하지 마세요.
- 같은 서버의 발송 전용 Postfix를 쓰려면 `mail.mode: postfix`와 `mail.from`을 설정합니다. 프로그램이 127.0.0.1의 25번 포트로 전달합니다. 별도 메일 서버 설치와 발신 도메인 설정이 필요합니다.
- 외부 SMTP를 쓰려면 `server/config/application-prod.yml`에 `mail.mode: smtp`, `mail.from`, `mail.smtp.host`, `mail.smtp.port`를 채웁니다. 인증이 필요하면 `.env`에 `SMTP_USERNAME`, `SMTP_PASSWORD`를 넣습니다. 465는 TLS, 587은 STARTTLS를 사용합니다.

## 검증

- 웹 타입 검사와 빌드는 `npm --prefix web run build`로 실행합니다.
- Windows에서 Chrome과 Python Playwright가 설치되어 있으면 루트에서 `cargo build --manifest-path server/Cargo.toml` 후 `python tools/test_accounts.py`로 확인합니다. 5180, 8080 포트가 비어 있어야 합니다. 테스트는 임시 DB를 사용합니다.
