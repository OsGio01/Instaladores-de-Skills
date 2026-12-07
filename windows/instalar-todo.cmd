@echo off
setlocal
chcp 65001 >nul
set "HERE=%~dp0"

echo === 1/2 Instalando skills (global, sin preguntas) ===
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%HERE%install.ps1" %*
if errorlevel 1 (
    echo.
    echo La instalacion fallo. Revisa el mensaje anterior.
    exit /b 1
)

echo.
echo === 2/2 Aplicando perfil dev ===
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%HERE%..\cambiar\windows\apply-profile.ps1" -Profile dev
exit /b %ERRORLEVEL%
