@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || goto :missing
if not exist "scripts\desktop\backup.mjs" goto :missing
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto :node
node.exe scripts\desktop\backup.mjs
set "result=%errorlevel%"
popd
pause
exit /b %result%

:node
echo Install Node.js 24 or newer with npm from https://nodejs.org/.
goto :stop
:missing
echo Open Vanilla Backup.cmd from the extracted application folder.
:stop
pause
exit /b 1
