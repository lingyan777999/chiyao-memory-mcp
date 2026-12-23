@echo off
setlocal
chcp 65001 >nul
title YinShiJinYi MCP
pushd "%~dp0" || exit /b 1
set "NODE_OPTIONS="
set "NODE_DISABLE_COMPILE_CACHE=1"
"runtime\node.exe" "src\portable.js"
if errorlevel 1 pause
popd
