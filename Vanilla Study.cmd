@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || goto :missing
if not exist "Vanilla Demo.cmd" goto :missing
call ".\Vanilla Demo.cmd" study
set "result=%errorlevel%"
popd
exit /b %result%

:missing
echo Extract the entire ZIP into one local folder, then open Vanilla Study.cmd.
pause
exit /b 1
