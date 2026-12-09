@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo [ERROR] dist\index.html not found.
  echo Run "npm install" and "npm run build" first.
  pause
  exit /b 1
)
py -3 preview.py
if errorlevel 1 pause
