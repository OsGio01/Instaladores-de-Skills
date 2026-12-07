@echo off
rem ============================================================
rem  SOLO LECTURA: no modifica opencode.jsonc ni las skills.
rem  Uso:
rem    ver-skills.cmd            (perfil activo)
rem    ver-skills.cmd estado     (perfil activo)
rem    ver-skills.cmd listar     (skills y su efecto)
rem ============================================================
setlocal
chcp 65001 >nul

set "MODE=%~1"
if "%MODE%"=="" set "MODE=estado"
if /I "%MODE%"=="estado" goto estado
if /I "%MODE%"=="status" goto estado
if /I "%MODE%"=="listar" goto listar
if /I "%MODE%"=="lista" goto listar
if /I "%MODE%"=="list" goto listar
if /I "%MODE%"=="-h" goto ayuda
if /I "%MODE%"=="--help" goto ayuda
if /I "%MODE%"=="ayuda" goto ayuda

echo Uso: ver-skills.cmd [estado^|listar]
exit /b 1

:estado
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\cambiar\windows\apply-profile.ps1" -Status
exit /b %ERRORLEVEL%

:listar
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\cambiar\windows\apply-profile.ps1" -List
exit /b %ERRORLEVEL%

:ayuda
echo Uso: ver-skills.cmd [estado^|listar]
echo   estado   Muestra el perfil activo (por defecto).
echo   listar   Lista skills y su efecto actual.
exit /b 0
