@echo off
cd /d "%~dp0"
echo Building the site...
call npx vite build
if errorlevel 1 (pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
echo.
echo Keep this window open. Send your friend the https link shown below.
ngrok http 5000
pause
