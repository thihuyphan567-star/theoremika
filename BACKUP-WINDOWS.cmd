@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo Private classroom only. Keep the receipt and backups in separate safe locations.
docker compose -f compose.yaml -f compose.ops.yaml run --rm -T snapshots backup
set "result=%ERRORLEVEL%"
if not "%result%"=="0" echo Backup not verified. See docs/OPERATIONS.md.
pause
exit /b %result%
