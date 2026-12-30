@echo off
setlocal EnableExtensions
title Vez - diagnostico
cd /d "%~dp0"

echo.
echo   ================================================
echo     VEZ - DIAGNOSTICO OPERACIONAL COMPLETO
echo   ================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [FALHA] Node.js nao instalado.
) else (
  for /f "delims=" %%v in ('node -v') do echo   [OK] Node.js %%v
)

where git >nul 2>nul
if errorlevel 1 (
  echo   [FALHA] Git nao instalado.
) else (
  for /f "delims=" %%v in ('git --version') do echo   [OK] %%v
)

echo.
echo   --- Servicos Locais ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',3001); $c.Close(); Write-Host '  [OK] Painel Web ativo em http://localhost:3001' } catch { Write-Host '  [INFO] Painel Web parado (porta 3001)' }"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:8085/' -TimeoutSec 3 | Out-Null; Write-Host '  [OK] Evolution API do Vez ativa em http://localhost:8085' } catch { Write-Host '  [AVISO] Evolution API do Vez offline em http://localhost:8085' }"
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/version' -TimeoutSec 3 | Out-Null; Write-Host '  [OK] Ollama ativo em http://localhost:11434' } catch { Write-Host '  [AVISO] Ollama offline em http://localhost:11434' }"

where wsl >nul 2>nul
if not errorlevel 1 (
  echo.
  echo   --- Containers Docker do Vez ---
  wsl -d Ubuntu -- bash -lc "docker ps -a --filter name=vez- --format '  {{.Names}} | {{.Status}} | {{.Ports}}'"
)

echo.
echo   --- Diagnostico do Motor ---
call npm run diagnostico --prefix motor

echo.
if /I not "%~1"=="--sem-pausa" pause
