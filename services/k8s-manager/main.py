"""
K8s Manager — FastAPI entrypoint.
Runs on port 5002.
"""
from __future__ import annotations
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from database import init_db
from routers import servers, clusters, provision, terminal

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s — %(message)s")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="K8s Manager",
    version="1.0.0",
    description="On-prem Kubernetes cluster lifecycle management API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(servers.router, prefix="/k8s-api")
app.include_router(clusters.router, prefix="/k8s-api")
app.include_router(provision.router, prefix="/k8s-api")
app.include_router(provision.ws_router)  # WS at /ws/provision/{id} — no prefix
app.include_router(terminal.router)      # WS at /ws/terminal/{id} — no prefix


@app.get("/k8s-api/health")
def health():
    return {"status": "ok", "service": "k8s-manager"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=settings.k8s_api_port, reload=True)
