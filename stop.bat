@echo off
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5000,5173,5174 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
