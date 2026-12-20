# 코드뜰 운영 문서

서버를 설치·설정하고 DB 를 관리하는 방법을 정리합니다. 기획은 [../01.기획](../01.기획/README.md), 설치와 설정 항목 전체는 저장소 루트 `README.md` 의 "설정" 절을 봅니다.

## 목차

| 문서 | 한 줄 요약 |
|---|---|
| [01_DB_provider.md](01_DB_provider.md) | DB 종류(duckdb, postgres, mysql, mssql, oracle)별 스키마 파일 구조, 표를 바꿀 때 함께 바꿀 것, 타입 대응, 확인 방법 |
| [02_회사계정_로그인.md](02_회사계정_로그인.md) | 회사 인증 서버(Spring Authorization Server 등 OIDC) 연결 설정, 인증 서버에 등록할 값, 계정 연결 규칙, 문제 해결 |
