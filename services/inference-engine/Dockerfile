# CPU image for development. For GPU, use: nvidia/cuda:12.1.0-cudnn8-runtime-ubuntu22.04
FROM python:3.11-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgl1-mesa-glx \
    && rm -rf /var/lib/apt/lists/*

# Install CPU-only torch (faster download; GPU machines swap to cu121 index)
RUN pip install --no-cache-dir torch==2.2.1 torchvision==0.17.1 --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN grep -v "^torch" requirements.txt | pip install --no-cache-dir -r /dev/stdin

COPY . .
RUN mkdir -p /app/models

CMD ["python", "main.py"]

# GPU variant — uncomment and rebuild with:
# docker build --build-arg BASE=nvidia/cuda:12.1.0-cudnn8-runtime-ubuntu22.04 -t inference-engine-gpu .
