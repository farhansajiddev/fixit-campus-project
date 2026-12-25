@echo off
setlocal
title FixIt Campus
cd /d "%~dp0"

echo ==================================================
echo   FixIt Campus - one-click setup and start
echo ==================================================
echo.

rem ---- 1. Node.js ------------------------------------------------
where node >nul 2>nul
if errorlevel 1 goto :install_node
echo [ok] Node.js found:
node -v
goto :node_ok

:install_node
echo [..] Node.js is not installed. Installing Node.js LTS with winget...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
echo.
echo Node.js was installed. Close this window and double-click run-windows.bat again.
pause
exit /b 0

:node_ok

rem ---- 2. Settings file -------------------------------------------
cd /d "%~dp0server"
node scripts\make-env.js
if errorlevel 1 goto :fail

rem ---- 3. Server packages -----------------------------------------
if exist node_modules goto :server_ok
echo [..] Installing server packages, this takes a minute...
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail
:server_ok
echo [ok] Server packages ready.

rem ---- 4. MongoDB -------------------------------------------------
node scripts\check-db.js
if not errorlevel 1 goto :db_ok

echo [..] Trying to start the MongoDB service...
net start MongoDB >nul 2>nul
timeout /t 3 /nobreak >nul
node scripts\check-db.js
if not errorlevel 1 goto :db_ok

echo.
echo MongoDB is not installed or not running.
choice /c YN /m "Install MongoDB Community Server now with winget"
if errorlevel 2 goto :db_help
winget install -e --id MongoDB.Server --accept-source-agreements --accept-package-agreements
net start MongoDB >nul 2>nul
timeout /t 5 /nobreak >nul
node scripts\check-db.js
if not errorlevel 1 goto :db_ok

:db_help
echo.
echo Could not reach MongoDB. Either:
echo   - install MongoDB Community Server from https://www.mongodb.com/try/download/community
echo     and tick "Install MongoDB as a Service", or
echo   - put a MongoDB Atlas connection string in server\.env as MONGODB_URI
echo Then run this file again.
pause
exit /b 1

:db_ok

rem ---- 5. Demo data (first run only) ------------------------------
if exist .seeded goto :seed_ok
echo [..] Loading demo accounts and requests...
call npm run seed
if errorlevel 1 goto :fail
echo done> .seeded
:seed_ok
echo [ok] Demo data loaded. Delete server\.seeded to reload it on the next run.

rem ---- 6. Website build -------------------------------------------
cd /d "%~dp0client"
if exist node_modules goto :client_pkgs_ok
echo [..] Installing website packages, this takes a minute...
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail
:client_pkgs_ok
if exist dist\index.html goto :client_ok
echo [..] Building the website...
call npm run build
if errorlevel 1 goto :fail
:client_ok
echo [ok] Website built.

rem ---- 7. Start ---------------------------------------------------
cd /d "%~dp0server"
echo.
echo ==================================================
echo   FixIt Campus is starting on http://localhost:5000
echo   Password for every demo account: Campus@123
echo     Student     farhan.sajid@campus.edu.pk
echo     Technician  bilal.tech@campus.edu.pk
echo     Staff       facilities@campus.edu.pk
echo     Admin       admin@campus.edu.pk
echo   Keep this window open. Press Ctrl+C to stop.
echo ==================================================
echo.
start "" cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:5000"
call npm start
pause
exit /b 0

:fail
echo.
echo Something went wrong above. Read the message, fix it, then run this file again.
pause
exit /b 1
