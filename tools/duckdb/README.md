# DuckDB CLI

개발용 DB(DuckDB) 명령줄 도구. 실행 파일은 git 에 올리지 않는다.

- 버전: v2.0.1 (Windows x64)
- 받는 곳: https://github.com/duckdb/duckdb/releases (`duckdb-cli-windows-amd64.zip`)

```bash
# 받기
gh release download v2.0.1 -R duckdb/duckdb -p "duckdb-cli-windows-amd64.zip" -D tools/duckdb
unzip tools/duckdb/duckdb-cli-windows-amd64.zip -d tools/duckdb

# 개발 DB 만들기(처음 한 번)
mkdir -p data
tools/duckdb/duckdb.exe data/codetteul.duckdb < server/db/duckdb/0001_init.sql

# 랭킹 보기
tools/duckdb/duckdb.exe data/codetteul.duckdb -c "SELECT * FROM ranking('week', current_date, 'all') ORDER BY rank LIMIT 10"
```
