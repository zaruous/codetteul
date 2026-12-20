@echo off
rem 개발 서버(Rust API 8080 + vite 5180)를 켜고 브라우저를 연다.
rem 서버마다 창이 하나씩 열리며, 창을 닫으면 그 서버가 꺼진다. 한꺼번에 끄려면 stop-dev.bat.
chcp 65001 >nul
setlocal

rem 저장소 루트로 이동 (서버가 server/config 와 .env 를 루트 기준으로 읽음)
cd /d "%~dp0.."

set "API_URL=http://127.0.0.1:8080/"
set "WEB_URL=http://127.0.0.1:5180/"

where cargo >nul 2>&1 || (echo [오류] cargo 가 없습니다. Rust 를 설치해 주세요. & goto :fail)
where npm   >nul 2>&1 || (echo [오류] npm 이 없습니다. Node.js 를 설치해 주세요. & goto :fail)

rem ---- API 서버 ----
curl -s -o nul --max-time 2 %API_URL% && (
  echo [API] 이미 켜져 있습니다: %API_URL%
) || (
  echo [API] 켜는 중... 첫 빌드는 몇 분 걸릴 수 있습니다.
  start "codetteul API :8080" cmd /k "chcp 65001 >nul & cargo run --manifest-path server/Cargo.toml"
)

rem ---- 웹(vite) ----
curl -s -o nul --max-time 2 %WEB_URL% && (
  echo [WEB] 이미 켜져 있습니다: %WEB_URL%
) || (
  if not exist "web\node_modules" (
    echo [WEB] node_modules 가 없어 npm ci 를 먼저 실행합니다.
    call npm --prefix web ci || goto :fail
  )
  echo [WEB] 켜는 중...
  start "codetteul WEB :5180" cmd /k "chcp 65001 >nul & npm --prefix web run dev"
)

rem ---- 둘 다 응답할 때까지 기다림 (최대 10분) ----
echo 서버가 뜨기를 기다립니다...
set /a WAITED=0
:wait
curl -s -o nul --max-time 2 %API_URL% || goto :notyet
curl -s -o nul --max-time 2 %WEB_URL% || goto :notyet
goto :ready
:notyet
set /a WAITED+=2
if %WAITED% geq 600 (echo [오류] 10분 안에 서버가 뜨지 않았습니다. 서버 창의 메시지를 확인해 주세요. & goto :fail)
ping -n 3 127.0.0.1 >nul
goto :wait

:ready
echo 준비됨. 브라우저를 엽니다: %WEB_URL%
start "" %WEB_URL%
endlocal
exit /b 0

:fail
endlocal
pause
exit /b 1
