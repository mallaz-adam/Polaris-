@echo off
setlocal
title Polaris
pushd "%~dp0" || exit /b 1

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Polaris needs Node.js 24. Install it from https://nodejs.org and double-click this file again.
  goto failed
)

rem The copy of the lock file says which packages were installed, so an update installs them again.
fc /b package-lock.json node_modules\installed-lock.json >nul 2>nul
if errorlevel 1 (
  echo Installing what Polaris needs. This happens once and uses the internet.
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto failed
  copy /y package-lock.json node_modules\installed-lock.json >nul
)

echo Building Polaris...
call npm.cmd run build >node_modules\build-log.txt 2>&1
if errorlevel 1 (
  type node_modules\build-log.txt
  goto failed
)

echo Opening Polaris. Keep this window open while you write.
call node_modules\.bin\electron.cmd %* .
if errorlevel 1 goto failed
popd
exit /b 0

:failed
echo(
echo Polaris could not start. The reason is above.
popd
pause
exit /b 1
