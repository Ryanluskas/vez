@echo off
setlocal EnableExtensions
title Vez - recuperar
cd /d "%~dp0"
if exist "D:\01_Projetos\Programacao\Bots_Automacoes\vez\painel\package.json" cd /d "D:\01_Projetos\Programacao\Bots_Automacoes\vez"

echo.
echo   ================================================
echo     VEZ - RECUPERACAO POS-DESLIGAMENTO
echo   ================================================
echo.

REM --- 1. Remove lock orfao caso processo antigo nao exista ---
if exist "motor\sessao\motor.lock" (
  echo   [INFO] Verificando lock anterior do motor...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$pidTxt = (Get-Content 'motor\sessao\motor.lock' -ErrorAction SilentlyContinue | Select-Object -First 1); if ($pidTxt -match '^\d+$') { $p = Get-Process -Id ([int]$pidTxt) -ErrorAction SilentlyContinue; if (-not $p -or $p.ProcessName -ne 'node') { Remove-Item 'motor\sessao\motor.lock' -Force; Write-Host '   [OK] Lock orfao removido.' } else { Write-Host '   [INFO] Motor ja esta ativo no PID' $pidTxt } }"
)

REM --- 2. Garante containers exclusivos vez-evolution-* ---
where wsl >nul 2>nul
if not errorlevel 1 (
  echo   [INFO] Verificando containers vez-evolution-*...
  wsl -d Ubuntu -- bash -lc "cd /mnt/d/01_Projetos/Programacao/Bots_Automacoes/vez && WSL_HOST_IP=$(ip route show default | cut -d' ' -f3) docker compose --env-file .env.evolution up -d evolution-postgres evolution-redis evolution-api" >nul 2>nul
)

REM --- 3. Executa plano deterministico de recuperacao e diagnostico ---
echo   [INFO] Gerando relatorio de recuperacao e saude...
node motor\src\operacao\cli_recuperacao.js

echo.
echo   [INFO] Pausas manuais foram preservadas. Nenhum envio incerto foi reenviado.
echo   [INFO] Use INICIAR-VEZ.bat para subir o painel e o motor com seguranca.
echo.
pause
