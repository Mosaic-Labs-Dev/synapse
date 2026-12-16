@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || goto :missing
if not exist "package-lock.json" goto :missing
if not exist "scripts\desktop\package-lock.json" goto :missing
if not exist ".env" goto :key
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto :node
where.exe npm.cmd >nul 2>&1
if errorlevel 1 goto :node
if not exist "node_modules" goto :setup
if exist "scripts\desktop\node_modules\.bin\electron.cmd" goto :launch

:setup
choice /C YN /M "Install Vanilla and the Electron desktop runtime from npm and GitHub"
if errorlevel 255 goto :failed
if errorlevel 2 goto :done
if not errorlevel 1 goto :failed
if exist "node_modules" goto :runtime
for /d %%D in ("packages\*") do if exist "%%~D\node_modules" goto :failed
call npm.cmd ci --include=dev
if errorlevel 1 goto :failed

:runtime
if exist "scripts\desktop\node_modules\.bin\electron.cmd" goto :launch
if exist "scripts\desktop\node_modules" goto :failed
call npm.cmd --prefix scripts\desktop ci
if errorlevel 1 goto :failed

:launch
echo Opening Vanilla. Keep this window open while you study.
call npm.cmd run build
if errorlevel 1 goto :failed
call npm.cmd --prefix scripts\desktop start
if errorlevel 1 goto :failed

:done
popd
exit /b 0

:key
echo Put your private .env with OPENAI_API_KEY beside package.json.
goto :stop
:node
echo Install Node.js 24 or newer with npm from https://nodejs.org/.
goto :stop
:missing
echo Extract the whole Vanilla application ZIP before opening Vanilla Desktop.cmd.
goto :stop
:failed
echo Could not start desktop study. Check the error above. Keep the original course folder.
echo Before using Vanilla Study.cmd, check the data folder in scripts\desktop\README.md.
:stop
pause
exit /b 1
