@echo off
title VisionNxt K8s Manager  ^|  port 5002
color 0B
setlocal

set K8S_DIR=%~dp0services\k8s-manager

echo.
echo  ================================================
echo   VisionNxt K8s Manager
echo   Port 5002  ^|  FastAPI  ^|  RKE2 / kubeadm
echo  ================================================
echo.

cd /d "%K8S_DIR%"

:: Check Python
python --version >NUL 2>&1
if errorlevel 1 (
    echo  ERROR: Python not found. Install Python 3.10+ and add to PATH.
    pause & exit /b 1
)

:: Create .env from example if it doesn't exist yet
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >NUL
        echo  [INFO]  Created .env from .env.example
        echo          Edit services\k8s-manager\.env to set ENCRYPTION_KEY.
        echo.
    )
)

:: Install requirements only if needed (checks for fastapi package)
python -c "import fastapi" >NUL 2>&1
if errorlevel 1 (
    echo  [1/2]  Installing Python requirements...
    pip install -r requirements.txt -q --no-warn-script-location
    if errorlevel 1 (
        echo  ERROR: pip install failed. Check requirements.txt and your network.
        pause & exit /b 1
    )
    echo         Done.
) else (
    echo  [1/2]  Requirements already installed — skipping.
)

:: Generate a valid Fernet encryption key if .env still has the placeholder
findstr /C:"your-base64-fernet-key-here" ".env" >NUL 2>&1
if not errorlevel 1 (
    echo.
    echo  [INFO]  Generating a new Fernet encryption key for .env...
    for /f "delims=" %%K in ('python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"') do set FKEY=%%K
    powershell -Command "(Get-Content '.env') -replace 'your-base64-fernet-key-here', '%FKEY%' | Set-Content '.env'"
    echo         ENCRYPTION_KEY written to .env
)

echo  [2/2]  Starting K8s Manager service...
echo.
echo    Health     :  http://localhost:5002/k8s-api/health
echo    API docs   :  http://localhost:5002/docs
echo    Servers    :  http://localhost:5002/k8s-api/servers/
echo    Clusters   :  http://localhost:5002/k8s-api/clusters/
echo.
echo    SSH Test   :  POST /k8s-api/servers/test-ssh
echo    Provision  :  POST /k8s-api/provision/{cluster_id}
echo    WS Logs    :  ws://localhost:5002/ws/provision/{job_id}
echo    Terminal   :  ws://localhost:5002/ws/terminal/{cluster_id}
echo.
echo  Press Ctrl+C to stop.
echo.

python main.py

pause
