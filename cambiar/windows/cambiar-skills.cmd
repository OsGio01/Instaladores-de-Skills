@echo off
rem ============================================================
rem  MODIFICA las skills activas (escribe opencode.jsonc).
rem  Uso:
rem    cambiar-skills.cmd                 (menu interactivo)
rem    cambiar-skills.cmd -Profile dev    (aplica un perfil)
rem    cambiar-skills.cmd -Profile dev+web  (combina perfiles)
rem    cambiar-skills.cmd -Profile web -DryRun
rem  En el menu tambien puedes escribir 1+4 o dev+web.
rem  Para solo consultar usa ..\..\windows\ver-skills.cmd
rem ============================================================
setlocal
chcp 65001 >nul

if /I "%~1"=="-Status" goto sololectura
if /I "%~1"=="-List" goto sololectura

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply-profile.ps1" %*
exit /b %ERRORLEVEL%

:sololectura
if /I "%~1"=="-Status" echo Eso es solo lectura. Usa: ..\..\windows\ver-skills.cmd estado
if /I "%~1"=="-List" echo Eso es solo lectura. Usa: ..\..\windows\ver-skills.cmd listar
exit /b 1
