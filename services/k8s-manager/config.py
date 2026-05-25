from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    database_url: str = "sqlite:///./k8s-manager.db"
    secret_key: str = "change-me-in-production-32-char-key"
    # Fernet key for encrypting SSH credentials (generate with Fernet.generate_key())
    # Valid Fernet key for dev. In production, set ENCRYPTION_KEY env var via .env
    # Generate a new one: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    encryption_key: str = "ZmDfcTF7_60GrrY167zsiPd67pEvs0aGOv2oasOM1Pg="
    cors_origins: list[str] = ["http://localhost:4000", "http://localhost:3000"]
    k8s_api_port: int = 5002

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache
def get_settings() -> Settings:
    return Settings()
