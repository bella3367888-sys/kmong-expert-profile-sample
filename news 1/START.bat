@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title 기사 작성 도우미

rem ── 1. Node.js 확인 ──
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [!] Node.js가 설치돼 있지 않아요.
  echo      잠시 뒤 열리는 nodejs.org 에서 "LTS" 버전을 설치한 뒤 다시 실행해 주세요.
  start "" https://nodejs.org/ko/download
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 22 goto badnode
if %NODE_MAJOR% GEQ 25 goto badnode

rem ── 2. 이미 켜져 있으면 브라우저만 연다 ──
curl -s -o nul http://127.0.0.1:3000/login >nul 2>nul
if not errorlevel 1 (
  start "" http://127.0.0.1:3000
  exit /b 0
)

rem ── 3. 처음 한 번: 설치와 준비 (몇 분 걸려요) ──
if not exist "node_modules\.nw-installed" (
  echo.
  echo  처음 실행이라 필요한 부품을 설치하고 있어요. 몇 분 걸려요...
  if exist "node_modules" rmdir /s /q "node_modules"
  call npm install --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto fail
  echo ok> "node_modules\.nw-installed"
  if exist ".next" rmdir /s /q ".next"
)
if not exist ".next\BUILD_ID" (
  echo.
  echo  프로그램을 준비하고 있어요. 1~3분 걸려요...
  call npm run build
  if errorlevel 1 goto fail
)

rem ── 4. 서버가 뜨면 브라우저를 연다 ──
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 120;$i++){try{Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:3000/login | Out-Null; Start-Process 'http://127.0.0.1:3000'; break}catch{Start-Sleep -Milliseconds 700}}"

echo.
echo  ==============================================
echo   기사 작성 도우미가 켜졌어요.
echo   브라우저 주소: http://127.0.0.1:3000
echo   핸드폰: 더보기 - 핸드폰에서 쓰기 에서 QR 코드를 찍으세요.
echo   이 창을 닫으면 프로그램이 꺼져요.
echo  ==============================================
echo.
rem 핸드폰(같은 와이파이·Tailscale)에서도 열 수 있게 켠다. 다른 곳에서는 접속할 수 없다.
set NW_ALLOW_LAN=1
call npm run start:phone
goto end

:badnode
echo.
echo  [!] 지금 Node.js 버전은 %NODE_MAJOR% 이에요. 24 또는 22 (LTS) 버전이 필요해요.
echo      설정 - 앱 에서 Node.js를 제거한 뒤, nodejs.org 에서 "LTS" 버전을 설치해 주세요.
start "" https://nodejs.org/ko/download
pause
exit /b 1

:fail
echo.
echo  [!] 준비 중에 오류가 났어요. 이 창의 마지막 부분을 사진으로 찍어 Claude에게 보내 주세요.
pause
exit /b 1

:end
endlocal
