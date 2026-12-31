@echo off
cd /d "%~dp0"
echo Connect ONE ZCM1 by USB. Wait until the instruction to unplug appears.
".venv\Scripts\python.exe" pair.py --pair
set "pair_result=%errorlevel%"
pause
exit /b %pair_result%
