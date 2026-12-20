@echo off
rem start-dev.bat 로 켠 개발 서버(8080, 5180)를 끈다.
chcp 65001 >nul
setlocal

for %%P in (8080 5180) do (
  set "FOUND="
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr /r /c:":%%P .*LISTENING"') do (
    set "FOUND=1"
    echo 포트 %%P 사용 중인 프로세스 %%I 를 끕니다.
    taskkill /PID %%I /T /F >nul 2>&1
  )
  if not defined FOUND echo 포트 %%P: 켜진 서버 없음
)

endlocal
