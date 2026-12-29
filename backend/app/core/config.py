"""Application settings, loaded from environment variables (see .env.example)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    firebase_project_id: str = ""
    firebase_credentials_path: str = ""
    firebase_credentials_json: str = ""
    cors_origins: str = "http://localhost:5173"
    rate_limit_default: str = "120/minute"
    rate_limit_write: str = "30/minute"
    cron_secret: str = ""                      # protects /api/maintenance/sweep; empty = endpoint disabled
    local_timezone: str = "Asia/Kolkata"       # used to judge NGO pickup hours

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]   # "https://x.app/" would never match a browser Origin

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
