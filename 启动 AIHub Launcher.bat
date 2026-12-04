@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title AIHub Launcher

echo ============================================
echo   AIHub Launcher - AI 桌面启动器与插件中心
echo ============================================

if not exist "node_modules" (
  echo [1/3] 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo [错误] npm install 失败，请检查 Node.js 与网络连接。
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] 正在构建前端界面...
  call npm run build
  if errorlevel 1 (
    echo [错误] 前端构建失败。
    pause
    exit /b 1
  )
)

echo [3/3] 正在启动 AIHub Launcher 桌面窗口...
if exist "node_modules\.bin\electron.cmd" (
  start "" /B cmd /c "node_modules\.bin\electron.cmd ."
) else (
  start "" /B cmd /c "npx electron ."
)

exit /b 0
