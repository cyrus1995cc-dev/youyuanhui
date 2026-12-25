@echo off
setlocal
chcp 65001 >nul
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 24+ is required. See the first-read file in this folder.
  pause
  exit /b 1
)
node "%~dp0runtime\scripts\start-all.mjs" %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
