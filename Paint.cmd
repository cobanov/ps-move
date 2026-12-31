@echo off
cd /d "%~dp0"
".venv\Scripts\python.exe" -B painting\desktop.py
if errorlevel 1 pause
