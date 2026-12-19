@echo off
setlocal
call "%~dp0scripts\project-env.cmd" || exit /b 1
if "%~1"=="" (
  call npm.cmd run dev -- --host 127.0.0.1
) else (
  call npm.cmd %*
)
exit /b %errorlevel%
