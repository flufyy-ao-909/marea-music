@echo off
rem Arranca el bot de Marea y lo relanza si se cae.
rem Doble clic para probarlo; para que arranque con Windows, crea un acceso
rem directo a este archivo en shell:startup (Win+R -> shell:startup).
rem Si ya hay una instancia corriendo, index.js sale con el codigo 78 y aqui
rem no se relanza nada: el acceso de arranque nunca crea un segundo bot.
setlocal
cd /d "%~dp0"

:loop
echo [%date% %time%] arrancando marea-bot...
node index.js
set "code=%errorlevel%"
if "%code%"=="78" (
  echo [%date% %time%] marea-bot ya estaba corriendo; no relanzo otra instancia.
  exit /b 0
)
echo [%date% %time%] el bot termino (codigo %code%); reintento en 10 s
timeout /t 10 /nobreak >nul
goto loop
