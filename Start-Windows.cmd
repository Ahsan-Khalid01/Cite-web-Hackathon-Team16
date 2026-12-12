@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 (
 echo Install Node.js 24 or newer from https://nodejs.org and reopen this file.
 pause
 exit /b 1
)
if not exist campus.db (
 node backend/seed.js
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
echo Open the address printed below. Keep this window open. Press Ctrl+C to stop.
node backend/server.js
pause
