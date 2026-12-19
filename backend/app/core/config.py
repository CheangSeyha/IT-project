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

    # Crawler. Identify the bot honestly; sites can contact the project through this URL.
    CRAWLER_USER_AGENT: str = "OpportunityHubBot/1.0 (+https://github.com/CheangSeyha/IT-project)"
    CRAWLER_DELAY_SECONDS: float = 2.0  # at least this long between requests to the same site
    CRAWLER_TIMEOUT_SECONDS: float = 20.0
    CRAWLER_MAX_RETRIES: int = 3  # retries on timeouts, 429 and 5xx, with exponential backoff
    CRAWLER_MAX_BYTES: int = 5_000_000  # refuse responses larger than this
    CRAWLER_OFFLINE: bool = False  # tests set this so nothing ever touches the network
    # Run sources whose schedule_mode is "scheduled" on their schedule_interval, in the background.
    # On by default; set it to false on all but one instance if several backends run (or sources
    # would be crawled twice). CRAWLER_OFFLINE (tests) keeps it off.
    CRAWLER_SCHEDULE_ENABLED: bool = True
    CRAWLER_SCHEDULE_CHECK_MINUTES: int = 10

    # Meilisearch: typo-tolerant keyword search. Empty MEILI_URL turns it off, and keyword search
    # uses the database instead (as it also does while Meilisearch is down or still indexing).
    MEILI_URL: str = ""  # e.g. http://localhost:7700, or http://meilisearch:7700 inside Docker Compose
    MEILI_MASTER_KEY: str = ""
    MEILI_INDEX: str = "opportunities"
    MEILI_TIMEOUT_SECONDS: float = 2.0

    # Email (sign-up verification codes). SMTP_HOST empty = not configured: in development the
    # code is written to the log (or to EMAIL_DEV_OUTBOX_DIR/outbox.jsonl when set); production
    # refuses to start without it.
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "OpportunityHub <no-reply@opphub.kh>"
    SMTP_USE_TLS: bool = True  # STARTTLS on 587; port 465 uses implicit TLS instead
    SMTP_TIMEOUT_SECONDS: float = 10.0
    EMAIL_DEV_OUTBOX_DIR: str = ""
    EMAIL_CODE_TTL_MINUTES: int = 15
    EMAIL_CODE_MAX_ATTEMPTS: int = 5
    EMAIL_RESEND_COOLDOWN_SECONDS: int = 60

    # New-listing email alerts (services/alerts.py). Off by default: turn on where the server runs
    # continuously (one instance only, or students would get each alert twice).
    ALERTS_ENABLED: bool = False
    ALERT_CHECK_MINUTES: int = 15
    # The site's address, for links in emails.
    FRONTEND_URL: str = "http://localhost:3000"

    # CV upload: the PDF is read in memory and never stored.
    CV_MAX_BYTES: int = 5_000_000
    CV_MAX_PAGES: int = 30
    CV_MAX_TEXT_CHARS: int = 200_000

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    @model_validator(mode="after")
    def _require_real_secret_in_production(self):
        if self.ENVIRONMENT.lower() == "production":
            if self.SECRET_KEY in INSECURE_SECRET_KEYS or len(self.SECRET_KEY) < MIN_SECRET_KEY_LENGTH:
                raise ValueError(
                    "SECRET_KEY must be set to a private random value of at least "
                    f"{MIN_SECRET_KEY_LENGTH} characters when ENVIRONMENT=production "
                    "(generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\")"
                )
            if not self.SMTP_HOST:
                raise ValueError("SMTP_HOST must be set when ENVIRONMENT=production: sign-up sends verification codes by email")
        return self

    class Config:
        case_sensitive = True
        env_file = ".env"


settings = Settings()
