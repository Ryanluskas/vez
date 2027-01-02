@echo off
setlocal EnableExtensions
title Vez - parar
cd /d "%~dp0"

echo.
echo   ================================================
echo     VEZ - ENCERRAMENTO SEGURO ^(SOMENTE O VEZ^)
echo   ================================================
echo.
echo   Outros projetos ^(allana-evolution, botzapzap_waha, etc.^) NAO serao afetados.
echo.

REM --- 1. Encerra Painel do Vez pelo PID salvo e titulo de janela ---
if exist ".vez-pids\painel.pid" (
  for /f "usebackq delims=" %%p in (".vez-pids\painel.pid") do (
    echo   [INFO] Encerrando arvore do painel ^(PID %%p^)...
    taskkill /PID %%p /T /F >nul 2>nul
  )
  del /q ".vez-pids\painel.pid" >nul 2>nul
)
taskkill /FI "WINDOWTITLE eq Vez - painel*" /T /F >nul 2>nul

REM --- 1b. Encerra Voice Studio do Vez pelo PID salvo ---
if exist ".vez-pids\voz.pid" (
  for /f "usebackq delims=" %%p in (".vez-pids\voz.pid") do (
    echo   [INFO] Encerrando arvore do Voice Studio ^(PID %%p^)...
    taskkill /PID %%p /T /F >nul 2>nul
  )
  del /q ".vez-pids\voz.pid" >nul 2>nul
)

REM --- 2. Encerra Motor do Vez pelo titulo e travas ---
taskkill /FI "WINDOWTITLE eq Vez - motor*" /T /F >nul 2>nul
if exist "motor\.vez.lock" (
  for /f "usebackq tokens=*" %%p in ("motor\.vez.lock") do (
    echo   [INFO] Verificando trava do motor ^(%%p^)...
  )
  del /q "motor\.vez.lock" >nul 2>nul
)
if exist "motor\sessao\motor.lock" (
  del /q "motor\sessao\motor.lock" >nul 2>nul
)

REM --- 3. Encerra apenas containers vez-evolution-* (preserva todos os demais) ---
where wsl >nul 2>nul
if not errorlevel 1 (
  echo   [INFO] Parando containers exclusivos vez-evolution-* ...
  wsl -d Ubuntu -- bash -lc "cd /mnt/d/01_Projetos/Programacao/Bots_Automacoes/vez && docker compose --env-file .env.evolution stop evolution-api evolution-postgres evolution-redis" >nul 2>nul
  if errorlevel 1 (
    echo   [AVISO] Nao foi possivel parar containers Docker do Vez ^(talvez ja estejam parados^).
  ) else (
    echo   [OK] Containers vez-evolution-* parados.
  )
)

REM --- 4. Caso o Ollama tenha sido iniciado pelo INICIAR-VEZ.bat ---
taskkill /FI "WINDOWTITLE eq Vez - Ollama*" /T /F >nul 2>nul

echo.
echo   [OK] Encerramento do Vez concluido com seguranca.
echo.
if /I not "%~1"=="--sem-pausa" pause
