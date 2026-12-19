@echo off
chcp 65001 >nul
setlocal
call "%~dp0scripts\project-env.cmd" || exit /b 1
title 法佑青年 · 手机局域网访问

if not exist "法佑青年-离线版.html" (
  echo 正在生成离线版本，请稍候...
  call npm.cmd run build:offline || exit /b 1
)

echo.
echo  请让手机连接与电脑相同的 Wi-Fi。
echo  打开下方打印的“手机访问”地址即可。
echo.
node scripts/serve-offline.mjs
pause >nul
