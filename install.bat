@echo off
setlocal
set "APP_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$s1 = $ws.CreateShortcut([IO.Path]::Combine($env:USERPROFILE,'Desktop','Nova Stream AI.lnk'));" ^
  "$s1.TargetPath = '%APP_DIR%start.bat';" ^
  "$s1.WorkingDirectory = '%APP_DIR%';" ^
  "$s1.Save();" ^
  "$s2 = $ws.CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Startup'),'Nova Stream AI.lnk'));" ^
  "$s2.TargetPath = '%APP_DIR%start.bat';" ^
  "$s2.WorkingDirectory = '%APP_DIR%';" ^
  "$s2.Save();"
echo.
echo Nova Stream AI installed:
echo   - Desktop shortcut: Nova Stream AI.lnk
echo   - Windows Startup: Nova Stream AI.lnk (runs automatically at login)
echo.
pause
