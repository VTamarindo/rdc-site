@echo off
cd /d "%~dp0"
echo Abrindo o sandbox em http://localhost:8090/
start "" http://localhost:8090/
node servidor.mjs 8090
pause
