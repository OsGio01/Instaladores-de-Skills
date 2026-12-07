# Clona los servicios externos opcionales (free-claude-code / freellmapi).
# Uso: .\install-services.ps1
# Es "best effort": si un repo falla, continua con el siguiente.

[CmdletBinding()]
param(
    [switch]$Force
)

$ErrorActionPreference = "Continue"

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

$base = Join-Path $env:USERPROFILE ".local\share\opencode\services"
New-Item -ItemType Directory -Path $base -Force | Out-Null

$git = Get-Command git.exe -ErrorAction SilentlyContinue
if (-not $git) { $git = Get-Command git -ErrorAction SilentlyContinue }
if (-not $git) {
    Write-Error "Git no esta instalado. Instala Git para clonar los servicios."
    exit 1
}

function Try-Clone([string]$Name, [string]$Url) {
    $dir = Join-Path $base $Name
    if (Test-Path -LiteralPath $dir) {
        Write-Host "$Name ya existe en $dir" -ForegroundColor Yellow
        return $true
    }
    Write-Host "Clonando $Name..." -ForegroundColor Cyan
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = & $git.Source clone $Url $dir 2>&1
        $code = $LASTEXITCODE
        foreach ($line in $output) { Write-Host $line }
    } finally {
        $ErrorActionPreference = $previous
    }
    if ($code -ne 0) {
        Write-Warning "No se pudo clonar $Name (codigo $code)."
        return $false
    }
    return $true
}

$ok = $true
if (-not (Try-Clone "free-claude-code" "https://github.com/alishahryar1/free-claude-code.git")) { $ok = $false }
if (-not (Try-Clone "freellmapi" "https://github.com/tashfeenahmed/freellmapi.git")) { $ok = $false }

Write-Host ""
Write-Host "Servicios en: $base" -ForegroundColor Green
Write-Host "Siguiente: entra a cada carpeta, sigue su README y anota el puerto/URL." -ForegroundColor Yellow
Write-Host "Luego configura providers en ~/.config/opencode/opencode.jsonc (ver GUIA, seccion 11)."
if (-not $ok) { exit 1 }
exit 0
