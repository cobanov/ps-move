@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
if not exist ".venv\Scripts\python.exe" (
  echo Run Setup.cmd in the project folder first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -B examples\air-paint\desktop.py
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
