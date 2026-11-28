@echo off
rem Arranca el bot de Marea y lo relanza si se cae.
rem Doble clic para probarlo; para que arranque con Windows, crea un acceso
rem directo a este archivo en shell:startup (Win+R -> shell:startup).
setlocal
cd /d "%~dp0"
set MESSAGE_CONTENT_INTENT=false

:loop
echo [%date% %time%] arrancando marea-bot...
node index.js
echo [%date% %time%] el bot termino (codigo %errorlevel%); reintento en 10 s
timeout /t 10 /nobreak >nul
goto loop
