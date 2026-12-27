@echo off
cd /d "%~dp0"
where npm >nul || (echo Install Node.js 24 from nodejs.org && pause && exit /b 1)
echo Deploy APEX RIDGE Grid to your Cloudflare Workers Free account
call npm ci || goto fail
call npx --yes wrangler@4.53.0 deploy || goto fail
echo Paste the workers.dev address into Multiplayer
pause
exit /b 0
:fail
echo Deployment not verified. Check the Cloudflare dashboard.
pause
exit /b 1
