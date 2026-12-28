@echo off
powershell -NoProfile -Command ^
  "$desk = [IO.Path]::Combine($env:USERPROFILE,'Desktop','Nova Stream AI.lnk');" ^
  "$start = [IO.Path]::Combine([Environment]::GetFolderPath('Startup'),'Nova Stream AI.lnk');" ^
  "Remove-Item $desk -ErrorAction SilentlyContinue;" ^
  "Remove-Item $start -ErrorAction SilentlyContinue;"
echo Shortcuts removed. (The app folder itself is kept so your data isn't lost.)
pause
