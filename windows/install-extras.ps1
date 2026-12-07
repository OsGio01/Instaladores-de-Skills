# Instalador de extras: MemPalace (Windows).
# Uso: .\install-extras.ps1 [-DryRun]
# Recomendado: usar instalar-skills.cmd para el paquete completo.

[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$Force,
    [switch]$NoCopy,
    [string]$Agent = "opencode"
)

$ErrorActionPreference = "Stop"

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

function Get-ToolPath([string]$Name) {
    $command = Get-Command ($Name + ".exe") -ErrorAction SilentlyContinue
    if (-not $command) { $command = Get-Command ($Name + ".cmd") -ErrorAction SilentlyContinue }
    if (-not $command) { $command = Get-Command $Name -ErrorAction SilentlyContinue }
    if ($command) { return $command.Source }
    return $null
}

$nodePath = Get-ToolPath "node"
if (-not $nodePath) {
    Write-Error "Node.js no esta instalado. Instala Node.js 22.20 o superior."
    exit 1
}
$npxPath = Get-ToolPath "npx"
if (-not $npxPath) {
    Write-Error "No se encontro npx. Reinstala Node.js."
    exit 1
}

if ($Force) { Write-Host "Modo -Force activado (sin comprobacion de version)." }

Write-Host "=== Instalando MemPalace (skills) ===" -ForegroundColor Cyan
$npxArgs = @("--yes", "skills@latest", "add", "MemPalace/mempalace", "-g", "-a", $Agent, "-y", "--skill", "*")
if (-not $NoCopy) { $npxArgs += "--copy" }

if ($DryRun) {
    Write-Host ("[dry-run] npx " + ($npxArgs -join " "))
    exit 0
}

$previous = $ErrorActionPreference
$ErrorActionPreference = "Continue"
try {
    $output = & $npxPath @npxArgs 2>&1
    $code = $LASTEXITCODE
    foreach ($line in $output) { Write-Host $line }
} finally {
    $ErrorActionPreference = $previous
}

if ($code -ne 0) {
    Write-Error "No se pudo instalar MemPalace (codigo $code)."
    exit $code
}

$config = Join-Path $env:USERPROFILE ".config\opencode\opencode.jsonc"
if (-not (Test-Path -LiteralPath (Split-Path $config))) {
    New-Item -ItemType Directory -Path (Split-Path $config) -Force | Out-Null
}
if (-not (Test-Path -LiteralPath $config)) {
    Set-Content -LiteralPath $config -Value "{`n  `"`$schema`": `"https://opencode.ai/config.json`"`n}" -Encoding ASCII
}

Write-Host ""
Write-Host "MemPalace instalado (skills: mempalace, mempalace-recall, mempalace-task)." -ForegroundColor Green
Write-Host "Servidor MCP: revisa el README de MemPalace y registralo con 'opencode mcp add'." -ForegroundColor Yellow
Write-Host "Config de OpenCode: $config"
exit 0
