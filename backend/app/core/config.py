"""
Core configuration settings loaded from environment variables.
Uses pydantic-settings for type-safe, validated config.
"""
from pydantic_settings import BaseSettings
from pydantic import field_validator
from typing import List
import json


class Settings(BaseSettings):
    # Application
    APP_NAME: str = "Supply Chain AI Platform"
    APP_ENV: str = "development"
    DEBUG: bool = True

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/supply_chain"

    # JWT Authentication
    SECRET_KEY: str = "change-this-super-secret-key-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # External API Keys (optional — will use mock data if not set)
    OPENWEATHER_API_KEY: str = ""
    ORS_API_KEY: str = ""          # OpenRouteService for route optimization
    NEWS_API_KEY: str = ""         # NewsAPI for logistics disruption news
    TOMTOM_API_KEY: str = ""       # TomTom for real-time traffic flow

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:5173", "http://localhost:3000"]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            return json.loads(v)
        return v

    class Config:
        env_file = ".env"
        case_sensitive = True


# Singleton instance used throughout the app
settings = Settings()
