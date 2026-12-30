from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List, Literal
from urllib.parse import urlsplit

from dotenv import dotenv_values
from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"
_RUNTIME_BASE = Path("/tmp/smartdoc") if os.environ.get("VERCEL") else BACKEND_DIR


class Settings(BaseSettings):
    """Application settings loaded from backend/.env."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    # Application
    APP_NAME: str = "SmartDoc"
    APP_ENV: str = "development"
    LOG_LEVEL: str = "INFO"
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_ANDROID_CLIENT_ID: str = ""
    PASSWORD_RESET_ORIGIN: str = ""
    GMAIL_SENDER: str = ""
    GMAIL_APP_PASSWORD: str = Field(default="", repr=False)

    # JWT Authentication
    JWT_SECRET_KEY: str = Field(repr=False)
    JWT_ALGORITHM: Literal["HS256", "HS384", "HS512"] = "HS256"
    JWT_EXPIRE_MINUTES: int = Field(default=1440, gt=0)

    CRON_SECRET: str = Field(default="", repr=False)
    TRUSTED_PROXY_HEADER: str = ""

    # Runtime log path
    LOG_DIR: str = str(_RUNTIME_BASE / "logs")

    # Groq Reasoning Model
    GROQ_API_KEY: str = Field(default="", repr=False)
    GROQ_MODEL: str = "openai/gpt-oss-20b"

    GOOGLE_EMBED_MODEL: Literal["gemini-embedding-2"] = "gemini-embedding-2"

    # Google AI Studio vision
    GOOGLE_API_KEY: str = Field(default="", repr=False)
    GOOGLE_VISION_MODEL: str = Field(default="gemini-3.1-flash-lite", pattern=r"^[a-zA-Z0-9._-]+$")
    MAX_CONCURRENT_IMAGE_CAPTIONS: int = Field(default=2, ge=1, le=8)

    # MongoDB Atlas
    MONGODB_URI: str = Field(default="mongodb://localhost:27017", repr=False)
    MONGODB_DB_NAME: str = "smartdoc"

    # Optional Redis Cache (fail-open; falls back to MongoDB/in-memory when unset or unreachable)
    REDIS_URL: str = Field(default="", repr=False)
    REDIS_ENABLED: bool = True
    REDIS_KEY_PREFIX: str = "smartdoc:v1"

    # Firecrawl single-page link scraper (used when users send URLs in chat)
    FIRECRAWL_API_KEY: str = Field(default="", repr=False)
    FIRECRAWL_TIMEOUT_SECONDS: int = Field(default=30, ge=5, le=120)

    # Pinecone
    PINECONE_API_KEY: str = Field(default="", repr=False)
    PINECONE_INDEX_NAME: str = "smartdoc-gemini-3072"
    PINECONE_DIMENSION: int = Field(default=3072, ge=3072, le=3072)
    PINECONE_AUTO_CREATE: bool = True
    PINECONE_CLOUD: str = "aws"
    PINECONE_REGION: str = "us-east-1"

    # Concurrency, Chunking & RAG Tuning
    EMBEDDING_BATCH_SIZE: int = Field(default=32, ge=1, le=64)
    CHUNK_SIZE: int = Field(default=1400, ge=128, le=8000)
    CHUNK_OVERLAP: int = Field(default=140, ge=0)
    EMBEDDING_RPM: int = Field(default=0, ge=0)
    VISION_RPM: int = Field(default=0, ge=0)
    GROQ_RPM: int = Field(default=0, ge=0)
    FIRECRAWL_RPM: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def _validate_security_settings(self) -> "Settings":
        if self.CHUNK_OVERLAP >= self.CHUNK_SIZE:
            raise ValueError("CHUNK_OVERLAP must be smaller than CHUNK_SIZE.")
        key = self.JWT_SECRET_KEY.strip()
        if len(key) < 32 or key.lower().startswith(("smartdoc-dev-", "change_this", "change_me")):
            raise ValueError("Configure JWT_SECRET_KEY with a random secret of at least 32 characters.")
        if self.is_production and self.LOG_LEVEL.upper() in {"DEBUG", "NOTSET"}:
            self.LOG_LEVEL = "INFO"
        if self.is_production:
            missing = []
            if not self.CRON_SECRET.strip():
                missing.append("CRON_SECRET")
            if not self.MONGODB_URI.strip() or self.MONGODB_URI.strip() == "mongodb://localhost:27017":
                missing.append("MONGODB_URI")
            if not self.GROQ_API_KEY.strip():
                missing.append("GROQ_API_KEY")
            if not self.GOOGLE_API_KEY.strip():
                missing.append("GOOGLE_API_KEY")
            if not self.PINECONE_API_KEY.strip():
                missing.append("PINECONE_API_KEY")
            if missing:
                raise ValueError(f"Missing required production settings: {', '.join(missing)}.")
        for origin in self.cors_origins_list:
            parts = urlsplit(origin)
            if (parts.scheme not in {"http", "https"} or not parts.hostname or "*" in origin
                    or parts.username is not None or origin != f"{parts.scheme}://{parts.netloc}"
                    or any(c.isspace() for c in origin) or "\\" in origin):
                raise ValueError("CORS_ORIGINS requires exact HTTP or HTTPS origins.")
            _ = parts.port  # Validate explicit port numbers.
        return self

    @property
    def secure_cookies(self) -> bool:
        return self.is_production or bool(os.getenv("VERCEL"))

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() == "production" or os.getenv("VERCEL_ENV") == "production"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip().rstrip("/") for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    # Local Windows shells can inherit a key from a different Pinecone project.
    # Treat the local key and index as a pair. Hosted secrets retain precedence.
    if (settings.APP_ENV.strip().lower() == "development" and not settings.is_production
            and not os.getenv("VERCEL") and ENV_FILE.is_file()):
        local = dotenv_values(ENV_FILE, encoding="utf-8")
        key = (local.get("PINECONE_API_KEY") or "").strip()
        if key and key != "your_pinecone_api_key_here":
            settings.PINECONE_API_KEY = key
            settings.PINECONE_INDEX_NAME = (local.get("PINECONE_INDEX_NAME") or settings.PINECONE_INDEX_NAME).strip()
    return settings
