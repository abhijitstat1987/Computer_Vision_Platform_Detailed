@echo off
title VisionNxt Dataset Manager  ^|  port 5003
color 0D
setlocal

set DS_DIR=%~dp0services\dataset-manager

echo.
echo  ================================================
echo   VisionNxt Dataset Manager
echo   Port 5003  ^|  COCO + ImageNet + YOLOv8
echo  ================================================
echo.

cd /d "%DS_DIR%"

:: Check Python
python --version >NUL 2>&1
if errorlevel 1 (
    echo  ERROR: Python not found. Install Python 3.10+ and add to PATH.
    pause & exit /b 1
)

:: Create .env from example if missing
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >NUL
        echo  [INFO]  Created .env from .env.example
        echo          Edit services\dataset-manager\.env to set API keys:
        echo            ANTHROPIC_API_KEY  — for smart LLM instruction parsing
        echo            HF_TOKEN          — for ImageNet via HuggingFace
        echo.
    )
)

:: Install requirements if needed
python -c "import fastapi" >NUL 2>&1
if errorlevel 1 (
    echo  [1/2]  Installing Python requirements (first run)...
    pip install -r requirements.txt -q --no-warn-script-location
    if errorlevel 1 (
        echo  ERROR: pip install failed. Check your network and requirements.txt.
        pause & exit /b 1
    )
    echo         Done.
) else (
    echo  [1/2]  Requirements already installed.
)

:: Check ultralytics (needed for training)
python -c "import ultralytics" >NUL 2>&1
if errorlevel 1 (
    echo  [+]  Installing ultralytics for YOLOv8 training...
    pip install ultralytics -q --no-warn-script-location
)

echo  [2/2]  Starting Dataset Manager service...
echo.
echo    Health    :  http://localhost:5003/ds-api/health
echo    API Docs  :  http://localhost:5003/docs
echo    COCO cats :  http://localhost:5003/ds-api/coco/categories
echo    Datasets  :  http://localhost:5003/ds-api/datasets
echo.
echo    Chat      :  POST /ds-api/chat           ^(LLM instruction^)
echo    Download  :  POST /ds-api/download        ^(direct download^)
echo    Train     :  POST /ds-api/training/start  ^(YOLOv8 finetune^)
echo    WS logs   :  ws://localhost:5003/ws/ds/{job_id}
echo.
echo    First COCO download caches annotations ^(~25 MB^) then streams images.
echo    ImageNet requires HF_TOKEN in .env.
echo    LLM parsing requires ANTHROPIC_API_KEY in .env ^(fallback: regex^).
echo.
echo  Press Ctrl+C to stop.
echo.

python main.py

pause
