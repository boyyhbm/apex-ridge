@echo off
setlocal
cd /d "%~dp0"
where npm >nul || (echo Install Node.js 24 from nodejs.org && pause && exit /b 1)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" || (echo Install Node.js 24 && pause && exit /b 1)
echo Deploy APEX RIDGE Grid to your Cloudflare Workers Free account
echo Stay on the Free plan. This updates apex-ridge-grid and runs a two-client test.
set "WRANGLER_SEND_METRICS=false"
if not exist ".wrangler" mkdir ".wrangler"
set "WRANGLER_OUTPUT_FILE_PATH=%CD%\.wrangler\grid.ndjson"
if exist "%WRANGLER_OUTPUT_FILE_PATH%" del "%WRANGLER_OUTPUT_FILE_PATH%" || goto fail
call npm ci || goto fail
call npx --yes wrangler@4.53.0 deploy || goto fail
node scripts/delivery/verify-grid.mjs || goto fail
pause
exit /b 0
:fail
echo Deployment not verified. Check the Cloudflare dashboard.
pause
exit /b 1
