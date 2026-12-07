# Aplica un perfil de skills en OpenCode (Windows).
# Uso:
#   .\apply-profile.ps1                      (menu interactivo)
#   .\apply-profile.ps1 -Profile dev
#   .\apply-profile.ps1 -Profile dev+web     (combina perfiles)
#   .\apply-profile.ps1 -Profile dev,web     (equivale a dev+web)
#   .\apply-profile.ps1 -Status
#   .\apply-profile.ps1 -List
#   .\apply-profile.ps1 -Profile dev -DryRun
#
# Recomendado: usar cambiar-skills.cmd (evita el bloqueo de ExecutionPolicy).

[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string[]]$Profile,
    [switch]$Status,
    [switch]$List,
    [switch]$DryRun,
    [string]$Config,
    [switch]$Help
)

$ErrorActionPreference = "Stop"

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$helper = Join-Path $here "..\skills-config.mjs"

if ($Help) {
    Write-Host "Uso: .\apply-profile.ps1 [-Profile <nombre>] [-Status] [-List] [-DryRun] [-Config <ruta>]"
    Write-Host "Combina perfiles con + o coma: -Profile dev+web  |  -Profile dev,web"
    Write-Host "Perfiles: ver skills.profile.json"
    exit 0
}

if (-not (Test-Path -LiteralPath $helper)) {
    Write-Error "No se encontro el motor: $helper"
    exit 1
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCommand) { $nodeCommand = Get-Command node -ErrorAction SilentlyContinue }
if (-not $nodeCommand) {
    Write-Error "Node.js no esta instalado. Instala Node.js 22.20 o superior y vuelve a intentar."
    exit 1
}

$argsList = @()
if ($Status) {
    $argsList += "status"
} elseif ($List) {
    $argsList += "list"
} elseif ($Profile) {
    $argsList += @("apply", ($Profile -join "+"))
}
if ($DryRun) { $argsList += "--dry-run" }
if ($Config) { $argsList += @("--config", $Config) }

& $nodeCommand.Source $helper @argsList
$code = $LASTEXITCODE
if ($null -eq $code) { $code = 0 }
exit $code
