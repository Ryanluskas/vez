# ==============================================================================
# Vez - Liberar Webhook da Evolution API (porta TCP 3333) SOMENTE para o WSL2
# Execute em um PowerShell como Administrador (apenas uma vez).
# Restrito a interface virtual "vEthernet (WSL)" — NAO expoe para LAN/Wi-Fi/Internet.
# ==============================================================================

$ErrorActionPreference = "Stop"

$nomeRegra = "Vez Webhook 3333 (WSL2 Only)"
$porta = 3333
$interfaceWsl = "vEthernet (WSL)"

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Error "Execute este script em um PowerShell aberto como Administrador."
  exit 1
}

$existente = Get-NetFirewallRule -DisplayName $nomeRegra -ErrorAction SilentlyContinue
if ($existente) {
  Write-Host "Regra '$nomeRegra' ja existe. Atualizando..." -ForegroundColor Yellow
  Remove-NetFirewallRule -DisplayName $nomeRegra
}

New-NetFirewallRule `
  -DisplayName $nomeRegra `
  -Description "Permite exclusivamente que containers Docker no WSL2 entreguem webhooks da Evolution API ao motor Vez na porta TCP 3333." `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalPort $porta `
  -InterfaceAlias $interfaceWsl `
  -Profile Any `
  -Enabled True | Out-Null

Write-Host "[OK] Regra '$nomeRegra' criada com sucesso (restrita a '$interfaceWsl', TCP $porta)." -ForegroundColor Green
Get-NetFirewallRule -DisplayName $nomeRegra | Select-Object DisplayName, Direction, Action, Enabled | Format-Table -AutoSize
