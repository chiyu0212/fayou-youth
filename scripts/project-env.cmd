@echo off
rem Caller uses SETLOCAL. All settings are scoped to the current project process.
cd /d "%~dp0.." || exit /b 1
set "PROJECT_RUNTIME=%CD%\.runtime"
set "TEMP=%PROJECT_RUNTIME%\tmp"
set "TMP=%TEMP%"
set "TMPDIR=%TEMP%"
set "USERPROFILE=%PROJECT_RUNTIME%\profile"
set "HOME=%USERPROFILE%"
set "APPDATA=%USERPROFILE%\AppData\Roaming"
set "LOCALAPPDATA=%USERPROFILE%\AppData\Local"
set "npm_config_userconfig=%PROJECT_RUNTIME%\user.npmrc"
set "npm_config_cache=%PROJECT_RUNTIME%\npm-cache"
set "npm_config_logs_dir=%PROJECT_RUNTIME%\logs"
set "npm_config_prefix=%PROJECT_RUNTIME%\npm-global"
set "npm_config_devdir=%PROJECT_RUNTIME%\node-gyp"
set "PLAYWRIGHT_BROWSERS_PATH=%PROJECT_RUNTIME%\browsers"
for %%D in ("%TEMP%" "%APPDATA%" "%LOCALAPPDATA%" "%npm_config_cache%" "%npm_config_logs_dir%" "%PLAYWRIGHT_BROWSERS_PATH%") do (
  if not exist "%%~D\" mkdir "%%~D"
  if not exist "%%~D\" exit /b 1
)
if exist "%PROJECT_RUNTIME%\node\node.exe" set "PATH=%PROJECT_RUNTIME%\node;%PATH%"
exit /b 0
