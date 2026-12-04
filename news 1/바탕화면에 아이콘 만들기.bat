@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$d=[Environment]::GetFolderPath('Desktop');" ^
  "$s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d '기사 작성 도우미.lnk'));" ^
  "$s.TargetPath=(Join-Path '%~dp0' 'START.bat');" ^
  "$s.WorkingDirectory='%~dp0';" ^
  "$s.IconLocation=(Join-Path '%~dp0' 'public\icon.ico');" ^
  "$s.WindowStyle=7;" ^
  "$s.Description='기사 작성 도우미 실행';" ^
  "$s.Save()"
if errorlevel 1 (
  echo  [!] 바로가기를 만들지 못했어요. 이 창을 사진으로 찍어 Claude에게 보내 주세요.
) else (
  echo  바탕화면에 "기사 작성 도우미" 아이콘을 만들었어요. 이제 그 아이콘을 두 번 누르면 실행돼요.
)
pause
