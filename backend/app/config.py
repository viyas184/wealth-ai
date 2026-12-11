"""Application configuration loaded from environment variables / .env files."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

# Look for .env in backend/ first, then monorepo root
_BACKEND_DIR = Path(__file__).resolve().parent.parent
_ROOT_DIR = _BACKEND_DIR.parent


class Settings(BaseSettings):
    """Centralized settings for Wealth AI backend."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_DIR / ".env"), str(_BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Wealth AI India API"
    app_version: str = "1.0.0"

    # Gemini AI
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    gemini_fallback_models: str = "gemini-4-hydrogen,gemini-2.5-flash"

    # Optional NewsAPI
    news_api_key: str = ""

    # Database (SQLite by default; swap to PostgreSQL / Supabase URI directly)
    database_url: str = f"sqlite:///{(_BACKEND_DIR / 'wealth_ai.db').as_posix()}"

    # CORS
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def fallback_model_list(self) -> List[str]:
        models = [self.gemini_model]
        for m in self.gemini_fallback_models.split(","):
            cleaned = m.strip()
            if cleaned and cleaned not in models:
                models.append(cleaned)
        return models

    @property
    def has_gemini_key(self) -> bool:
        return bool(self.gemini_api_key and self.gemini_api_key.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
