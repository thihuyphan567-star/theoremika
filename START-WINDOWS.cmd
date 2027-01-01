@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where docker >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop is required. See README.md.
  pause
  exit /b 1
)
docker info >nul 2>nul
if errorlevel 1 (
  echo Start Docker Desktop and wait for the engine, then launch this file again.
  pause
  exit /b 1
)
docker compose up --build -d
if errorlevel 1 (
  echo Docker Compose could not start Theoremika.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$limit=(Get-Date).AddSeconds(90); do { try { $h=Invoke-RestMethod -Uri 'http://127.0.0.1:3087/health' -TimeoutSec 2; if ($h.ready) { exit 0 } } catch {}; Start-Sleep -Seconds 1 } while ((Get-Date) -lt $limit); exit 1"
if errorlevel 1 (
  echo The app has not reported ready. Run: docker compose logs app
  pause
  exit /b 1
)
set "THEOREMIKA_SETUP_URL="
for /f "delims=" %%A in ('docker compose exec -T app node server/provision.mjs owner') do set "THEOREMIKA_SETUP_URL=%%A"
if not defined THEOREMIKA_SETUP_URL (
  echo No setup URL was returned. Inspect docker compose logs app.
  pause
  exit /b 1
)
start "" "%THEOREMIKA_SETUP_URL%"
