from typing import List
from pydantic import model_validator
from pydantic_settings import BaseSettings

# Keys that are checked into this repo (config default, .env.example, docker-compose).
# They are fine for local development but must never sign real users' tokens.
DEV_SECRET_KEY = "dev-secret-key-opphub-cambodia-2026-super-secure"
INSECURE_SECRET_KEYS = {DEV_SECRET_KEY, "dev-secret-key-change-in-production"}
MIN_SECRET_KEY_LENGTH = 32


class Settings(BaseSettings):
    PROJECT_NAME: str = "OpportunityHub API"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"

    # "development" (default) or "production". Production refuses to start with an unsafe SECRET_KEY.
    ENVIRONMENT: str = "development"

    # Security
    SECRET_KEY: str = DEV_SECRET_KEY
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Database: Defaults to SQLite for zero-setup local dev, connects to Postgres in prod
    DATABASE_URL: str = "sqlite+aiosqlite:///./opphub.db"

    # CORS: browser origins allowed to call the API. In .env, write it as a JSON list:
    # CORS_ORIGINS='["https://opphub.example.com"]'
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    @model_validator(mode="after")
    def _require_real_secret_in_production(self):
        if self.ENVIRONMENT.lower() == "production":
            if self.SECRET_KEY in INSECURE_SECRET_KEYS or len(self.SECRET_KEY) < MIN_SECRET_KEY_LENGTH:
                raise ValueError(
                    "SECRET_KEY must be set to a private random value of at least "
                    f"{MIN_SECRET_KEY_LENGTH} characters when ENVIRONMENT=production "
                    "(generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\")"
                )
        return self

    class Config:
        case_sensitive = True
        env_file = ".env"


settings = Settings()
