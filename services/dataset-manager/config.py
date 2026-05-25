from pydantic_settings import BaseSettings
from functools import lru_cache
from pathlib import Path


class Settings(BaseSettings):
    ds_api_port: int = 5003
    cors_origins: list[str] = ["http://localhost:4000", "http://localhost:3000"]

    # LLM for instruction parsing (Claude Haiku — fast and cheap)
    anthropic_api_key: str = ""

    # HuggingFace token — needed for imagenet-1k access
    hf_token: str = ""

    # Data root — all downloads and training artifacts go here
    data_root: str = str(Path(__file__).parent / "data")

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache
def get_settings() -> Settings:
    return Settings()
