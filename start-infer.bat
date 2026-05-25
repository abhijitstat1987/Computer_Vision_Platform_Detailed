@echo off
title VisionNxt Inference Upload Service  ^|  port 5001
color 0B
setlocal

set INFER_DIR=%~dp0services\inference-engine

echo.
echo  ================================================
echo   VisionNxt Inference Upload Service
echo   Port 5001  ^|  YOLOv8n CPU  ^|  FastAPI
echo  ================================================
echo.

cd /d "%INFER_DIR%"

:: Check Python
python --version >NUL 2>&1
if errorlevel 1 (
    echo  ERROR: Python not found. Install Python 3.10+ and add to PATH.
    pause & exit /b 1
)

:: Install CPU-only requirements (skip if already installed)
echo  [1/2]  Installing requirements-upload.txt (CPU-only)...
pip install -r requirements-upload.txt -q --no-warn-script-location
if errorlevel 1 (
    echo  WARNING: Some packages may have failed. Trying to start anyway...
)

:: Install torch CPU if CUDA torch is not present
python -c "import torch" >NUL 2>&1
if errorlevel 1 (
    echo  [+]  Installing PyTorch CPU...
    pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu -q
)

echo  [2/2]  Starting inference service...
echo.
echo    Endpoint  :  http://localhost:5001/infer
echo    Health    :  http://localhost:5001/health
echo    Usecases  :  http://localhost:5001/usecases
echo.
echo    First run downloads YOLOv8n model (~6 MB).
echo    Set MOCK_INFERENCE=true to skip YOLO entirely.
echo.

set MOCK_INFERENCE=false
set INFER_PORT=5001

python infer_upload.py

pause
