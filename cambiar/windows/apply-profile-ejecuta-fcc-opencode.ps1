# Compatibilidad: nombre antiguo del script de perfiles.
# Delega todo en apply-profile.ps1.

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
& (Join-Path $here "apply-profile.ps1") @args
exit $LASTEXITCODE
