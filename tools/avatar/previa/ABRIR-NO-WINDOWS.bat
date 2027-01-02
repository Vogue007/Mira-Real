@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 22 ou mais novo em https://nodejs.org e abra este arquivo de novo. & pause & exit /b)
if not exist node_modules call npm install
start "" http://localhost:8090/previa
call npm start
pause
