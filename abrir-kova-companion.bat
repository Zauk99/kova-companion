@echo off
title Kova Companion (Puerto 3001)
cd /d "%~dp0"

if not exist ".next\BUILD_ID" (
  echo [Kova Companion] Primera ejecucion detectada. Compilando produccion...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Fallo la compilacion. Revisa los mensajes anteriores.
    pause
    exit /b 1
  )
)

echo [Kova Companion] Arrancando en http://localhost:3001 (visible en Wi-Fi local)...
start "" "http://localhost:3001"
call npx next start -H 0.0.0.0 -p 3001
pause