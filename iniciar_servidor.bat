@echo off
echo ========================================
echo  Servidor de Riego Inteligente ESP32
echo ========================================
echo.
echo Verificando Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js no esta instalado
    echo.
    echo Descargalo desde: https://nodejs.org
    echo.
    pause
    exit
)
echo.
echo Iniciando servidor...
echo.
node server.js
pause
