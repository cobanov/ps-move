@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist ".venv\Scripts\pythonw.exe" (
  echo Run Setup.cmd first. See README.md.
  pause
  exit /b 1
)
start "" ".venv\Scripts\pythonw.exe" -m src.bridge.dashboard
