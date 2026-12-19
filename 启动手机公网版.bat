@echo off
chcp 65001 >nul
setlocal
call "%~dp0scripts\project-env.cmd" || exit /b 1
title 法佑青年 · 手机公网访问

if not exist "法佑青年-离线版.html" (
  echo 正在生成离线版本，请稍候...
  call npm.cmd run build:offline || exit /b 1
)

echo.
echo  正在建立公网访问地址，请稍候...
echo  成功后可用手机在任意网络访问。
echo.
node scripts/public-share.mjs
pause >nul
