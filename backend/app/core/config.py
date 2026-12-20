"""Application configuration loaded from environment with safe local-demo defaults."""

from __future__ import annotations

import os
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
_IS_VERCEL = bool(os.environ.get("VERCEL"))
DEFAULT_DB_PATH = Path("/tmp/roadguard_demo.db") if _IS_VERCEL else (BACKEND_DIR / "data" / "roadguard_demo.db")


class Settings(BaseSettings):
    """Runtime settings for the ROADGUARD AI demo backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ROADGUARD AI"
    app_env: str = "demo"
    host: str = "127.0.0.1"
    port: int = 8000
    database_url: str = f"sqlite:///{DEFAULT_DB_PATH}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
    log_level: str = "INFO"

    default_gate_distance_m: float = 10.0
    default_response_check_distance_m: float = 120.0
    default_buzzer_cooldown_sec: int = 45
    default_repeat_l2_count: int = 3
    default_repeat_l2_window_min: int = 10

    @field_validator("cors_origins")
    @classmethod
    def _strip_origins(cls, value: str) -> str:
        return value.strip()

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
