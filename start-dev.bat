@echo off
title VisionNxt DSMS — Full Dev Stack
color 0A
setlocal EnableDelayedExpansion

set ROOT=%~dp0
set API_DIR=%ROOT%services\platform-api
set INFER_DIR=%ROOT%services\inference-engine
set K8S_DIR=%ROOT%services\k8s-manager
set DS_DIR=%ROOT%services\dataset-manager

echo.
echo  ================================================
echo   VisionNxt DSMS  ^|  Local Dev Stack
echo   BPCL Bina Refinery AI Safety Monitoring
echo  ================================================
echo.

:: ── 1. Redis ─────────────────────────────────────────────────────────────────
echo  [1/5]  Redis...
tasklist /FI "IMAGENAME eq redis-server.exe" 2>NUL | find /I "redis-server.exe" >NUL
if errorlevel 1 (
    if exist "C:\redis\redis-server.exe" (
        start "Redis Server" /MIN "C:\redis\redis-server.exe"
        timeout /t 2 /nobreak >NUL
        echo         Started  ^(C:\redis\redis-server.exe^)
    ) else (
        echo         WARNING: redis-server.exe not found at C:\redis\
        echo         Start Redis manually before using the app.
    )
) else (
    echo         Already running
)

:: ── 2. Platform API ──────────────────────────────────────────────────────────
echo  [2/5]  Platform API  ^(port 3001^)...
netstat -ano 2>NUL | find ":3001 " | find "LISTENING" >NUL
if not errorlevel 1 (
    echo         WARNING: port 3001 already in use — skipping API start
) else (
    start "VisionNxt API  ^|  port 3001" cmd /k "cd /d "%API_DIR%" & node_modules\.bin\ts-node-dev --respawn --transpile-only src\index.ts"
    echo         Launched in new window
)

:: ── 3. Inference Upload Service ──────────────────────────────────────────────
echo  [3/5]  Inference service  ^(port 5001^)...
netstat -ano 2>NUL | find ":5001 " | find "LISTENING" >NUL
if not errorlevel 1 (
    echo         Already running
) else (
    python --version >NUL 2>&1
    if errorlevel 1 (
        echo         SKIPPED: Python not found — run start-infer.bat separately
    ) else (
        start "VisionNxt Infer  ^|  port 5001" cmd /k "cd /d "%INFER_DIR%" & set MOCK_INFERENCE=false & python infer_upload.py"
        echo         Launched  ^(first run downloads YOLOv8n ~6 MB^)
    )
)

:: ── 4. K8s Manager ───────────────────────────────────────────────────────────
echo  [4/5]  K8s Manager  ^(port 5002^)...
netstat -ano 2>NUL | find ":5002 " | find "LISTENING" >NUL
if not errorlevel 1 (
    echo         Already running
) else (
    python --version >NUL 2>&1
    if errorlevel 1 (
        echo         SKIPPED: Python not found — run start-k8s.bat separately
    ) else (
        if not exist "%K8S_DIR%\.env" (
            if exist "%K8S_DIR%\.env.example" copy "%K8S_DIR%\.env.example" "%K8S_DIR%\.env" >NUL
        )
        start "VisionNxt K8s Manager  ^|  port 5002" cmd /k "cd /d "%K8S_DIR%" & python main.py"
        echo         Launched in new window
    )
)

:: ── 5. Dataset Manager ───────────────────────────────────────────────────────
echo  [5/6]  Dataset Manager  ^(port 5003^)...
netstat -ano 2>NUL | find ":5003 " | find "LISTENING" >NUL
if not errorlevel 1 (
    echo         Already running
) else (
    python --version >NUL 2>&1
    if errorlevel 1 (
        echo         SKIPPED: Python not found — run start-dataset.bat separately
    ) else (
        if not exist "%DS_DIR%\.env" (
            if exist "%DS_DIR%\.env.example" copy "%DS_DIR%\.env.example" "%DS_DIR%\.env" >NUL
        )
        start "VisionNxt Dataset Mgr  ^|  port 5003" cmd /k "cd /d "%DS_DIR%" & python main.py"
        echo         Launched in new window
    )
)

:: ── 6. Frontend ──────────────────────────────────────────────────────────────
echo  [6/6]  Frontend  ^(port 4000^)...
netstat -ano 2>NUL | find ":4000 " | find "LISTENING" >NUL
if not errorlevel 1 (
    echo         WARNING: port 4000 already in use — skipping Frontend start
) else (
    start "VisionNxt Frontend  ^|  port 4000" cmd /k "cd /d "%ROOT%" & node_modules\.bin\vite"
    echo         Launched in new window
)

:: ── Done ─────────────────────────────────────────────────────────────────────
echo.
echo  ================================================
echo.
echo    Frontend   :  http://localhost:4000
echo    API        :  http://localhost:3001/api/ping
echo    Inference  :  http://localhost:5001/health
echo    K8s Mgr    :  http://localhost:5002/k8s-api/health
echo    Dataset Mgr:  http://localhost:5003/ds-api/health
echo.
echo    Login      :  admin@dsms.io  /  Admin@123
echo.
echo    Test Lab   :  Violation Dashboard → "Test Inference"
echo    Test data  :  python tools\download_test_assets.py
echo.
echo    To stop all services:  stop-dev.bat
echo.
echo  ================================================
echo.
pause
