# 코드뜰 (codetteul)

AI와 함께 만든 작업물을 공유하는 사내 개발자 커뮤니티.

- 서버: Rust (axum + sqlx) — `server/` (다음 단계)
- DB: PostgreSQL — 새 DB `codetteul` (다음 단계, 생성 전 확인)
- UI: React + Vite + TypeScript — `web/`

## 현재 상태: 웹 시안 (더미 데이터)

화면은 `web/src/data/mock.ts` 의 더미 데이터로 동작합니다. 화면은 `web/src/data/store.ts` 의 함수만 부르므로,
서버 연결 단계에서는 이 파일의 함수 내부를 API 호출로 바꿉니다.

```bash
cd web
npm install
npm run dev      # http://localhost:5180
npm run build    # 타입 검사 + 빌드
```

- 오른쪽 위 원형 버튼에서 "다른 사람으로 보기"로 사용자를 바꿔 볼 수 있습니다 (본인 평가 금지, 하루 1회 조회 확인용).
- 임시 저장은 브라우저 localStorage 에 저장됩니다. 나머지 변경은 새로고침하면 초기화됩니다.

## 비밀값

비밀번호·키는 코드에 넣지 않고 `.env` 에만 둡니다. `.env.example` 을 복사해서 쓰세요. `.env` 는 git 에 올라가지 않습니다.
