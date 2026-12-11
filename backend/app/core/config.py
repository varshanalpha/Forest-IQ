from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    APP_NAME: str = "FOREST IQ API"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = Field(
        ...,
        description="PostgreSQL SQLAlchemy connection string (e.g. postgresql+psycopg://user:pass@host:5432/forest_iq)",
    )
    CORS_ORIGINS: Annotated[list[str], NoDecode] = Field(default_factory=list)
    EE_PROJECT_ID: str | None = Field(
        default=None,
        description="Google Cloud Project ID registered with Google Earth Engine",
    )
    EE_REQUEST_TIMEOUT_SECONDS: float = Field(
        default=30.0,
        ge=1.0,
        le=120.0,
        description="Timeout in seconds for synchronous Google Earth Engine metadata requests",
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return []
            if stripped.startswith("["):
                import json

                parsed = json.loads(stripped)
                return [str(origin).strip() for origin in parsed if str(origin).strip()]
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return [str(origin).strip() for origin in value if str(origin).strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
