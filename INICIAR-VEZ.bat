@echo off
setlocal EnableExtensions
title Vez - iniciar
cd /d "%~dp0"
if exist "D:\01_Projetos\Programacao\Bots_Automacoes\vez\painel\package.json" cd /d "D:\01_Projetos\Programacao\Bots_Automacoes\vez"

echo.
echo   ================================================
echo     VEZ - INICIALIZACAO LOCAL CONTROLADA
echo   ================================================
echo.

REM --- 1. Verifica Node.js e npm ---
where node >nul 2>nul
if errorlevel 1 (
  echo   [ERRO] Node.js nao encontrado. Instale em https://nodejs.org
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo   [ERRO] npm nao encontrado. Reinstale o Node.js.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo   [OK] Node.js %%v

REM --- 2. Garante dependencias ---
if not exist "painel\node_modules" (
  echo   [INFO] Instalando dependencias do painel...
  call npm install --prefix painel --silent
)
if not exist "motor\node_modules" (
  echo   [INFO] Instalando dependencias do motor...
  call npm install --prefix motor --silent
)

REM --- 3. Pasta de controle de PIDs exclusivos do Vez ---
if not exist ".vez-pids" mkdir ".vez-pids"

REM --- 4. Verifica WSL2 / Docker e sobe APENAS a stack Evolution do Vez (porta 8085) ---
where wsl >nul 2>nul
if errorlevel 1 (
  echo   [AVISO] WSL2 nao encontrado. Evolution API via Docker nao sera iniciada.
) else (
  echo   [INFO] Verificando stack Docker do Vez ^(Evolution API na porta 8085^)...
  wsl -d Ubuntu -- bash -lc "cd /mnt/d/01_Projetos/Programacao/Bots_Automacoes/vez && WSL_HOST_IP=$(ip route show default | cut -d' ' -f3) docker compose --env-file .env.evolution up -d evolution-postgres evolution-redis evolution-api" >nul 2>nul
  if errorlevel 1 (
    echo   [AVISO] Nao foi possivel subir os containers vez-evolution-*. Confira WSL2 e .env.evolution.
  ) else (
    echo   [OK] Containers vez-evolution-* verificados ^(outros projetos nao foram afetados^).
  )
)

REM --- 5. Verifica Ollama local (porta 11434) ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/version' -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" (
    echo   [INFO] Iniciando Ollama local em modo CPU ^(OLLAMA_LLM_LIBRARY=cpu^)...
    start "Vez - Ollama" /min cmd /c "set OLLAMA_LLM_LIBRARY=cpu&& set OLLAMA_VULKAN=0&& ""%LOCALAPPDATA%\Programs\Ollama\ollama.exe"" serve"
    timeout /t 4 /nobreak >nul
  ) else (
    echo   [AVISO] Ollama nao encontrado. Operando somente com provedores em nuvem configurados.
  )
) else (
  echo   [OK] Ollama respondendo em http://127.0.0.1:11434
)

REM --- 6. Verifica compilacao do painel ---
if not exist "painel\.next\BUILD_ID" (
  echo   [INFO] Compilando o painel Next.js...
  call npm run build --prefix painel
  if errorlevel 1 (
    echo   [ERRO] Falha ao compilar o painel.
    pause
    exit /b 1
  )
)

REM --- 7. Sobe o painel na porta 3001 (sem duplicar e sem conflitar com porta 3000) ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',3001); $c.Close(); exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  echo   [OK] Painel ja esta rodando em http://localhost:3001
) else (
  echo   [INFO] Iniciando painel em http://localhost:3001 ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c title Vez - painel ^&^& npm run start --prefix painel -- -p 3001' -WindowStyle Minimized -PassThru; Set-Content -Path '.vez-pids\painel.pid' -Value $p.Id"
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$fim=(Get-Date).AddSeconds(45); while((Get-Date) -lt $fim){ try{ $c=New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1',3001); $c.Close(); exit 0 }catch{ Start-Sleep -Milliseconds 500 } }; exit 1"
  if errorlevel 1 (
    echo   [AVISO] O painel demorou para responder na porta 3001.
  ) else (
    echo   [OK] Painel disponivel em http://localhost:3001
    start "" http://localhost:3001
  )
)

REM --- 8. Valida trava do Piloto Controlado e Supabase antes de iniciar o Motor ---
echo.
echo   [INFO] Validando seguranca do Piloto Controlado e conectividade Supabase...
node -e "import('./motor/src/ambiente.js').then(async ({ lerAmbiente }) => { const { validarConfiguracaoPilotoInicializacao } = await import('./motor/src/piloto.js'); try { const amb = lerAmbiente(); validarConfiguracaoPilotoInicializacao(); const r = await fetch(amb.url + '/auth/v1/health', { headers: { apikey: amb.chave }, signal: AbortSignal.timeout(8000) }); if (!r.ok) { console.log('SB_FAIL HTTP ' + r.status); process.exit(2); } console.log('PRONTO'); } catch (e) { console.error('[BLOQUEIO] ' + e.message); process.exit(3); } })"
set "CHECK_MOTOR=%ERRORLEVEL%"

if "%CHECK_MOTOR%"=="2" (
  echo.
  echo   [BLOQUEADO] Supabase inacessivel no momento ^(projeto pausado ou sem DNS^).
  echo   O painel foi aberto, mas o motor NAO sera conectado ao WhatsApp.
  echo.
  pause
  exit /b 0
)

if "%CHECK_MOTOR%"=="3" (
  echo.
  echo   [BLOQUEADO] O motor NAO foi iniciado por seguranca ^(verifique a mensagem acima^).
  echo   Configure VEZ_MODO_PILOTO_OBRIGATORIO=1 e PILOTO_TELEFONES_AUTORIZADOS com DDD em motor\.env
  echo   antes de conectar ao WhatsApp.
  echo.
  pause
  exit /b 0
)

REM --- 9. Limpa lock orfao, roda recuperacao pos-desligamento e preserva pausas manuais ---
if exist "motor\sessao\motor.lock" (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$pidTxt = (Get-Content 'motor\sessao\motor.lock' -ErrorAction SilentlyContinue | Select-Object -First 1); if ($pidTxt -match '^\d+$') { $p = Get-Process -Id ([int]$pidTxt) -ErrorAction SilentlyContinue; if (-not $p -or $p.ProcessName -ne 'node') { Remove-Item 'motor\sessao\motor.lock' -Force; Write-Host '   [OK] Lock orfao removido.' } }"
)
echo   [INFO] Executando verificacao de recuperacao pos-desligamento...
node motor\src\operacao\cli_recuperacao.js

echo.
echo   [OK] Pre-requisitos aprovados. Iniciando motor Vez (pausas manuais e piloto preservados)...
echo   Use PARAR-VEZ.bat para encerrar apenas os processos do Vez.
echo.
title Vez - motor
call npm start --prefix motor
pause
