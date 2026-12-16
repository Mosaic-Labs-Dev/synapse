@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || goto :noFolder
if not exist "package.json" goto :missing
if not exist "package-lock.json" goto :missing
if not exist "packages\web\test\course-browser.mjs" goto :missing

node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto :node
where.exe npm.cmd >nul 2>&1
if errorlevel 1 goto :node

set "task=demo"
if /i "%~1"=="study" set "task=dev:web"
if "%task%"=="dev:web" if not exist ".env" goto :key
if exist "node_modules" goto :run
for /d %%D in ("packages\*") do if exist "%%~D\node_modules" goto :partial
choice /C YN /M "Install the packages locked by Vanilla with npm.cmd ci and start Vanilla"
if errorlevel 255 goto :prompt
if errorlevel 2 goto :done
if not errorlevel 1 goto :done
call npm.cmd ci --include=dev
if errorlevel 1 goto :install

:run
if not exist "node_modules\tsx\package.json" goto :partial
echo Open the local address printed below in your browser. Keep this window open.
call npm.cmd run %task%
if errorlevel 1 goto :runFailed

:done
popd
exit /b 0

:key
echo Put your private .env file with OPENAI_API_KEY next to package.json.
echo Then reopen Vanilla Study.cmd. To try the sample without a key, open Vanilla Demo.cmd.
goto :failed
:missing
echo Extract the whole Vanilla ZIP, then open Vanilla Demo.cmd next to package-lock.json.
goto :failed
:node
echo Install Node.js 24 or newer with npm from https://nodejs.org/ and reopen this file.
goto :failed
:partial
echo An existing installation was found. Extract the ZIP into a new folder and try there.
goto :failed
:prompt
echo Could not ask for confirmation. Open PowerShell in this folder and run npm.cmd ci --include=dev then npm.cmd run %task%.
goto :failed
:install
echo Installation failed. Check the npm error above, then retry in a fresh folder.
goto :failed
:runFailed
echo Vanilla stopped. Check the error above. If the port is busy, close the earlier session.
echo If the installation was interrupted, try a fresh extraction.
:failed
popd
goto :stop
:noFolder
echo Extract the whole Vanilla ZIP to a local folder and reopen Vanilla Demo.cmd.
:stop
pause
exit /b 1
