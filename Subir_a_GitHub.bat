@echo off
chcp 65001 >nul
title Subir microrrutas a GitHub
cd /d "%~dp0"

echo === Probando antes de subir ===
pushd web
call npm run lint
if errorlevel 1 goto noprobado
call npm test
if errorlevel 1 goto noprobado
popd

echo.
echo === Cambios pendientes ===
git status --short
echo.
set "MSG="
set /p MSG=Describa el cambio (Enter = "Actualizacion"): 
if "%MSG%"=="" set "MSG=Actualizacion"

git fetch origin main
if errorlevel 1 goto error
git add -A

rem Supabase aplica solas en la base REAL las migraciones que llegan a main
set "MIGRA="
for /f "delims=" %%F in ('git diff --name-only --no-renames --diff-filter^=AM origin/main -- supabase/migrations') do (
    echo   MIGRACION: %%F
    set "MIGRA=1"
)
if not defined MIGRA goto guardar
echo.
echo *** OJO: esas migraciones se aplican SOLAS en la base real al subir. ***
echo Haga antes una copia de la base ^(scripts/backup.sh^).
set "RESP="
set /p RESP=Escriba SI para continuar: 
if /i not "%RESP%"=="SI" goto cancelado

:guardar
git diff --cached --quiet || git commit -m "%MSG%"

echo.
echo === Trayendo cambios de GitHub ===
git pull --rebase --autostash origin main
if errorlevel 1 goto error

echo.
echo === Subiendo a GitHub ===
git push origin main
if errorlevel 1 goto error

echo.
echo Listo: codigo subido a github.com/diegozvanegas-sudo/microrutas
pause
exit /b 0

:noprobado
popd
echo.
echo *** No se subio nada: fallaron las pruebas. Copie el mensaje de arriba y pidale ayuda a Claude. ***
pause
exit /b 1

:cancelado
echo.
echo No se subio nada.
pause
exit /b 1

:error
echo.
echo *** Hubo un problema. Copie el mensaje de arriba y pidale ayuda a Claude. ***
pause
exit /b 1
