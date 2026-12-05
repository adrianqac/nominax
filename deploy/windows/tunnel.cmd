@echo off
rem Túnel de Cloudflare propio de Nominax (aparte del de Petite Sunshine).
rem Lo ejecuta la tarea programada "Nominax-Tunel" como SYSTEM al iniciar Windows.
rem El token y la ruta de cloudflared.exe los deja install-tunnel.ps1 junto a este archivo.
setlocal
set "BASE=%~dp0"
if not exist "%BASE%logs" mkdir "%BASE%logs"
set /p CLOUDFLARED=<"%BASE%cloudflared-path.txt"
rem cloudflared lee el token de TUNNEL_TOKEN: así no aparece en la lista de procesos.
set /p TUNNEL_TOKEN=<"%BASE%tunnel-token.txt"

:loop
echo [%date% %time%] Iniciando el tunel>> "%BASE%logs\tunnel.log"
"%CLOUDFLARED%" tunnel --no-autoupdate run >> "%BASE%logs\tunnel.log" 2>&1
echo [%date% %time%] El tunel se detuvo con codigo %errorlevel%; reinicio en 10 s>> "%BASE%logs\tunnel.log"
ping -n 11 127.0.0.1 >nul
goto loop
