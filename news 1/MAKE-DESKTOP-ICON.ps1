# 바탕화면에 "기사 작성 도우미" 바로가기를 만든다.
$ErrorActionPreference = 'Stop'
try {
  $app = Split-Path -Parent $MyInvocation.MyCommand.Path
  $desktop = [Environment]::GetFolderPath('Desktop')
  $link = Join-Path $desktop '기사 작성 도우미.lnk'
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
  $s.TargetPath = Join-Path $app 'START.bat'
  $s.WorkingDirectory = $app
  $s.IconLocation = (Join-Path $app 'public\icon.ico') + ',0'
  $s.WindowStyle = 7
  $s.Description = '기사 작성 도우미 실행'
  $s.Save()
  Write-Host ''
  Write-Host "  바탕화면에 '기사 작성 도우미' 아이콘을 만들었어요."
  Write-Host "  위치: $link"
  Write-Host '  이제 그 아이콘을 두 번 누르면 실행돼요.'
} catch {
  Write-Host ''
  Write-Host '  [!] 바로가기를 만들지 못했어요. 이 창을 사진으로 찍어 Claude에게 보내 주세요.'
  Write-Host "  $($_.Exception.Message)"
}
Write-Host ''
Read-Host '  엔터를 누르면 창이 닫혀요'
