@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist ".venv\Scripts\python.exe" (
  echo Run Setup.cmd in the project folder first.
  pause
  exit /b 1
)
echo Connect ONE ZCM1 by USB. Wait until the instruction to unplug appears.
".venv\Scripts\python.exe" -m src.bluetooth.pair --pair
set "result=%errorlevel%"
pause
exit /b %result%
