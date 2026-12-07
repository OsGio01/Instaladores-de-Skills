# Instalador de skills para OpenCode (Windows).
# Instala de forma automatica y global en ~/.config/opencode/skills.
#
# Uso:
#   .\install.ps1
#   .\install.ps1 -DryRun
#   .\install.ps1 -Repos "obra/superpowers","anthropics/skills"
#
# Recomendado: usar instalar-skills.cmd (evita el bloqueo de ExecutionPolicy).

[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$Force,
    [switch]$NoCopy,
    [switch]$ContinueOnError,
    [switch]$NoFallback,
    [string]$Agent = "opencode",
    [string[]]$Repos = @(
        "obra/superpowers",
        "anthropics/skills",
        "juliusbrussee/caveman",
        "affaan-m/ecc",
        "MemPalace/mempalace"
    )
)

$ErrorActionPreference = "Stop"

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$MinimumNode = [version]"22.20.0"
$NpxPath = $null

function Get-ToolPath([string]$Name) {
    $command = Get-Command ($Name + ".exe") -ErrorAction SilentlyContinue
    if (-not $command) { $command = Get-Command ($Name + ".cmd") -ErrorAction SilentlyContinue }
    if (-not $command) { $command = Get-Command $Name -ErrorAction SilentlyContinue }
    if ($command) { return $command.Source }
    return $null
}

function Get-NodeVersion([string]$NodePath) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try { $raw = & $NodePath --version 2>$null } finally { $ErrorActionPreference = $previous }
    if ($raw -match "(\d+)\.(\d+)\.(\d+)") {
        return [version]("{0}.{1}.{2}" -f $Matches[1], $Matches[2], $Matches[3])
    }
    return $null
}

function Invoke-Npx([string[]]$NpxArgs) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & $script:NpxPath @NpxArgs 2>&1
        $code = $LASTEXITCODE
        foreach ($line in $output) { Write-Host $line }
    } finally {
        $ErrorActionPreference = $previous
    }
    if ($null -eq $code) { $code = 127 }
    return [int]$code
}

function Invoke-NodeScript([string]$ScriptPath, [string[]]$NodeArgs) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & $script:NodePath $ScriptPath @NodeArgs 2>&1
        $code = $LASTEXITCODE
        foreach ($line in $output) { Write-Host $line }
    } finally {
        $ErrorActionPreference = $previous
    }
    if ($null -eq $code) { $code = 127 }
    return [int]$code
}

# --- Comprobaciones -------------------------------------------------------
$nodePath = Get-ToolPath "node"
if (-not $nodePath) {
    Write-Error "Node.js no esta instalado. Instala Node.js 22.20 o superior desde https://nodejs.org"
    exit 1
}
$nodeVersion = Get-NodeVersion $nodePath
if (-not $nodeVersion -or $nodeVersion -lt $MinimumNode) {
    $found = if ($nodeVersion) { $nodeVersion.ToString() } else { "desconocida" }
    $message = "El CLI 'skills' requiere Node.js 22.20 o superior. Version detectada: $found"
    if (-not $Force) {
        Write-Error "$message`nUsa -Force solo si sabes que tu version funciona."
        exit 1
    }
    Write-Warning $message
}

$NpxPath = Get-ToolPath "npx"
if (-not $NpxPath) {
    Write-Error "No se encontro npx. Reinstala Node.js e intenta de nuevo."
    exit 1
}

$skillsDir = Join-Path $env:USERPROFILE ".config\opencode\skills"
$fetchScript = Join-Path (Split-Path -Parent $PSScriptRoot) "tools\fetch-skills.mjs"
$failures = @()

if (-not $env:SKILLS_CLONE_TIMEOUT_MS) { $env:SKILLS_CLONE_TIMEOUT_MS = "600000" }

Write-Host "Node: $nodeVersion"
Write-Host "npx : $NpxPath"
Write-Host "Destino: $skillsDir"
Write-Host "Agente: $Agent"

$repoTotal = $Repos.Count
$repoIndex = 0
foreach ($repo in $Repos) {
    $repoIndex++
    Write-Host ""
    Write-Host "=== Instalando $repo ===" -ForegroundColor Cyan
    if (-not $DryRun -and $repoTotal -gt 0) {
        $percent = [int]((($repoIndex - 1) / $repoTotal) * 100)
        Write-Progress -Activity "Instalando skills" -Status "[$repoIndex/$repoTotal] $repo" -PercentComplete $percent
    }

    $npxArgs = @("--yes", "skills@latest", "add", $repo, "-g", "-a", $Agent, "-y", "--skill", "*")
    if (-not $NoCopy) { $npxArgs += "--copy" }

    if ($DryRun) {
        Write-Host ("[dry-run] npx " + ($npxArgs -join " "))
        continue
    }

    $code = Invoke-Npx $npxArgs
    if ($code -ne 0 -and -not $NoFallback -and (Test-Path -LiteralPath $fetchScript)) {
        Write-Warning "npx fallo para $repo (codigo $code). Intento descarga directa de respaldo..."
        $fallbackArgs = @($fetchScript, "--repos", $repo, "--dest", $skillsDir)
        $code = Invoke-NodeScript $fetchScript $fallbackArgs
        if ($code -eq 0) { Write-Host "Respaldo completado para $repo." -ForegroundColor Green }
    }
    if ($code -ne 0) {
        $failures += $repo
        $message = "Fallo la instalacion de $repo (codigo $code)."
        if ($ContinueOnError) {
            Write-Warning $message
            continue
        }
        Write-Error "$message`nRevisa tu conexion y vuelve a ejecutar el script."
        exit $code
    }
}
Write-Progress -Activity "Instalando skills" -Completed

if ($DryRun) {
    Write-Host ""
    Write-Host "[dry-run] No se instalo nada." -ForegroundColor Yellow
    exit 0
}

Write-Host ""
$agentsDir = Join-Path $env:USERPROFILE ".agents\skills"
foreach ($dir in @($skillsDir, $agentsDir)) {
    if (Test-Path -LiteralPath $dir) {
        $installed = @(Get-ChildItem -LiteralPath $dir -Directory -ErrorAction SilentlyContinue)
        Write-Host "Skills en $dir : $($installed.Count)" -ForegroundColor Green
        if ($dir -eq $skillsDir -and $installed.Count -gt 0) {
            $installed | Sort-Object Name | ForEach-Object { Write-Host "  - $($_.Name)" }
        }
    }
}
if (-not (Test-Path -LiteralPath $skillsDir) -and -not (Test-Path -LiteralPath $agentsDir)) {
    Write-Warning "No se encontro ninguna carpeta de skills. Revisa la salida anterior."
}

if ($failures.Count -gt 0) {
    Write-Warning ("Repos con error: " + ($failures -join ", "))
}

Write-Host ""
Write-Host "Siguiente paso: ..\cambiar\windows\cambiar-skills.cmd -Profile dev" -ForegroundColor Yellow
if ($failures.Count -gt 0) { exit 1 }
exit 0
