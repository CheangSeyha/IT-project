import pytest
from pydantic import ValidationError

from app.core.config import Settings, DEV_SECRET_KEY

STRONG = "k" * 48


def test_development_allows_the_dev_key():
    assert Settings(ENVIRONMENT="development", SECRET_KEY=DEV_SECRET_KEY).SECRET_KEY == DEV_SECRET_KEY


@pytest.mark.parametrize("key", [DEV_SECRET_KEY, "dev-secret-key-change-in-production", "too-short"])
def test_production_refuses_unsafe_keys(key):
    with pytest.raises(ValidationError, match="SECRET_KEY"):
        Settings(ENVIRONMENT="production", SECRET_KEY=key)


def test_production_accepts_a_strong_key():
    assert Settings(ENVIRONMENT="Production", SECRET_KEY=STRONG, SMTP_HOST="smtp.example.com").SECRET_KEY == STRONG


def test_cors_origins_can_be_set_from_env(monkeypatch):
    monkeypatch.setenv("CORS_ORIGINS", '["https://opphub.example.com"]')
    assert Settings().CORS_ORIGINS == ["https://opphub.example.com"]


# US-09 (test plan: docs/testing/student-verify-cv-test-plan.md)
def test_production_requires_smtp():
    with pytest.raises(ValidationError, match="SMTP_HOST"):
        Settings(ENVIRONMENT="production", SECRET_KEY=STRONG, SMTP_HOST="")
    assert Settings(ENVIRONMENT="production", SECRET_KEY=STRONG, SMTP_HOST="smtp.example.com").SMTP_HOST


def test_development_runs_without_smtp():
    assert Settings(ENVIRONMENT="development", SMTP_HOST="").SMTP_HOST == ""
