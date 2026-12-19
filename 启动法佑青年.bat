@echo off
chcp 65001 >nul
setlocal
call "%~dp0scripts\project-env.cmd" || exit /b 1
title 法佑青年 · 离线版
echo.
echo  正在打开「法佑青年」大学生普法系统...
echo.

if not exist "法佑青年-离线版.html" (
  echo  首次使用，正在生成离线版本，请稍候...
  call npm.cmd run build:offline || exit /b 1
)

for /d %%D in ("%PLAYWRIGHT_BROWSERS_PATH%\chromium-*") do (
  if exist "%%~fD\chrome-win64\chrome.exe" (
    start "" "%%~fD\chrome-win64\chrome.exe" --user-data-dir="%PROJECT_RUNTIME%\profile\offline-browser" --no-first-run --no-default-browser-check "%~dp0法佑青年-离线版.html"
    exit /b 0
  )
)
echo 未找到项目内浏览器，请先在本目录运行 .\run.cmd run browser:install。
echo 离线文件已就绪，你也可以手动打开“法佑青年-离线版.html”。
pause
exit /b 1
