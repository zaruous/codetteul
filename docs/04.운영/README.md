# 코드뜰 운영 문서

서버를 설치·설정하고 DB 를 관리하는 방법을 정리합니다. 기획은 [../01.기획](../01.기획/README.md)을 봅니다.

## 목차

| 문서 | 한 줄 요약 |
|---|---|
| [01_DB_provider.md](01_DB_provider.md) | DB 종류(duckdb, postgres, mysql, mssql, oracle)별 스키마 파일 구조, 표를 바꿀 때 함께 바꿀 것, 타입 대응, 확인 방법 |
| [02_회사계정_로그인.md](02_회사계정_로그인.md) | 회사 인증 서버(Spring Authorization Server 등 OIDC) 연결 설정, 인증 서버에 등록할 값, 계정 연결 규칙, 문제 해결 |
| [03_설치와_실행.md](03_설치와_실행.md) | 기술 스택, 폴더 구조, 처음 설치, `scripts\start-dev.bat`·직접 실행, 첫 로그인, 검증 |
| [04_설정.md](04_설정.md) | 설정 파일 순서(application.yml → 프로필 → application-local.yml → 환경변수), 비밀값, 항목 전체 표 |
| [05_계정_분류_메일.md](05_계정_분류_메일.md) | 계정 관리, 분류 관리, 검색 규칙, 이메일 인증(local·postfix·smtp) |
| [06_GitHub_트렌딩.md](06_GitHub_트렌딩.md) | GitHub 트렌딩 게시판: RSS 피드 받기 설정(주소는 비밀값), 피드 형식(gt:* 요소), 표·API, 확인 방법 |
