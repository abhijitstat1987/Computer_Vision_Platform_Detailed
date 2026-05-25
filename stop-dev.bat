@echo off
title VisionNxt DSMS — Stop All Services
color 0C
echo.
echo  Stopping VisionNxt dev stack...
echo.

:: Kill Node processes (API + Vite)
taskkill /F /IM node.exe >NUL 2>&1
if errorlevel 1 (
    echo  [Node]   No node.exe processes found
) else (
    echo  [Node]   Stopped
)

:: Kill ts-node-dev if it left orphan processes
taskkill /F /IM ts-node-dev.exe >NUL 2>&1

:: Kill Python services (inference + k8s-manager uvicorn)
taskkill /F /IM python.exe >NUL 2>&1
if errorlevel 1 (
    echo  [Python] No python.exe processes found
) else (
    echo  [Python] Stopped  ^(inference + k8s-manager^)
)

:: Kill Redis (optional — comment out if you want Redis to keep running)
:: taskkill /F /IM redis-server.exe >NUL 2>&1

echo.
echo  All services stopped.
echo  Redis is still running (stop manually if needed: taskkill /F /IM redis-server.exe)
echo.
pause
