@echo off
setlocal
cd /d "%~dp0" || exit /b 1
docker info >nul 2>nul
if errorlevel 1 (
  echo Start Docker Desktop first. See README.md.
  pause
  exit /b 1
)
docker compose -p theoremika-courses41-demo -f compose.yaml -f compose.demo.yaml up --build -d
if errorlevel 1 (
  echo The demo could not start.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$limit=(Get-Date).AddSeconds(90); do { try { $h=Invoke-RestMethod -Uri 'http://127.0.0.1:3088/health' -TimeoutSec 2; if ($h.ready) { Start-Process 'http://127.0.0.1:3088'; exit 0 } } catch {}; Start-Sleep -Seconds 1 } while ((Get-Date) -lt $limit); exit 1"
if errorlevel 1 (
  echo The demo has not reported ready. Inspect Docker Desktop logs.
  pause
  exit /b 1
)
