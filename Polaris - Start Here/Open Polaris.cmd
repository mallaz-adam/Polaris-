@echo off
setlocal
title Polaris - Writing Room Review
pushd "%~dp0.." || goto missing_project
echo Opening Polaris in review mode...
echo Keep this terminal open while you use Polaris.
echo(

if not exist "package.json" goto missing_project
if not exist "node_modules\electron\dist\electron.exe" goto missing_dependencies
if not exist "dist\main\main.cjs" goto build
if not exist "dist\renderer\index.html" goto build
goto launch

:build
echo Building Polaris for this workspace...
call npm.cmd run build
if errorlevel 1 goto failed

:launch
"node_modules\electron\dist\electron.exe" . --writing-review
if errorlevel 1 goto failed
popd
exit /b 0

:missing_project
echo Keep this Start Here folder inside the Polaris project folder.
pause
exit /b 1

:missing_dependencies
echo This project needs its local Electron dependencies. Run npm.cmd ci in:
cd
echo Then double-click Open Polaris again.
popd
pause
exit /b 1

:failed
set "POLARIS_EXIT=%errorlevel%"
echo(
echo Polaris exited with error %POLARIS_EXIT%.
popd
pause
exit /b %POLARIS_EXIT%
