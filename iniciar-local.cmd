@echo off
setlocal
cd /d "%~dp0"
if not exist ".env" (
  copy ".env.example" ".env" >nul
  if errorlevel 1 exit /b 1
)
set "DATA_DIR=%~dp0data"
node --env-file=.env server.js
