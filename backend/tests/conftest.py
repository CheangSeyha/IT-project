import os
import tempfile

_TMP_DIR = tempfile.mkdtemp(prefix="opphub-tests-")
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{os.path.join(_TMP_DIR, 'test.db')}"
os.environ.setdefault("SECRET_KEY", "test-secret-key")
os.environ["CRAWLER_OFFLINE"] = "1"  # tests never touch the network; use the fake_web fixture
os.environ["MEILI_URL"] = ""  # Meilisearch off, whatever .env says; tests/search_fakes.py turns on a fake one

import pytest  # noqa: E402
from httpx import AsyncClient, ASGITransport  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.main import app  # noqa: E402
from app.core.database import engine, init_db, async_session_maker  # noqa: E402
from app.models import Base  # noqa: E402

PASSWORD = "password123"
STUDENT = "student@opphub.kh"
TEACHER = "teacher@opphub.kh"
STAFF = "staff@opphub.kh"
ADMIN = "admin@opphub.kh"


@pytest.fixture
async def fresh_db():
    """Drop every table, then migrate and seed again (like a first server start)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.execute(text("DROP TABLE IF EXISTS alembic_version"))  # so init_db migrates from scratch
    await init_db()
    yield


@pytest.fixture
async def db_session(fresh_db):
    async with async_session_maker() as session:
        yield session


@pytest.fixture
def fake_web():
    """Serve hand-written pages to the crawler instead of the internet."""
    from app.services.crawler import get_fetcher
    from tests.crawler_fakes import FakeWeb
    web = FakeWeb()
    app.dependency_overrides[get_fetcher] = lambda: web
    yield web
    app.dependency_overrides.pop(get_fetcher, None)


@pytest.fixture
async def client(fresh_db):
    from app.core.rate_limit import reset_all
    reset_all()  # in-memory limits would otherwise carry over between tests
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


class Outbox:
    """Stands in for the SMTP server: keeps every email the app sends. Set `fail` to simulate an outage."""

    def __init__(self):
        self.sent: list[dict] = []
        self.fail = False

    def send(self, to, subject, body):
        if self.fail:
            raise OSError("SMTP server unreachable")
        self.sent.append({"to": to, "subject": subject, "body": body})

    def last_code(self, email):
        import re
        mail = next(m for m in reversed(self.sent) if m["to"] == email)
        return re.search(r"\b(\d{6})\b", mail["body"]).group(1)


@pytest.fixture
def outbox(monkeypatch):
    from app.services import email as email_service
    box = Outbox()
    monkeypatch.setattr(email_service, "send_email", box.send)
    return box


async def register(client, email, password=PASSWORD, **extra):
    body = {"email": email, "password": password, "full_name": extra.pop("full_name", "New User"), **extra}
    res = await client.post("/api/v1/auth/register", json=body)
    assert res.status_code == 200, res.text
    return res.json()


async def verify(client, outbox, email, password=PASSWORD):
    """Sign in and confirm the emailed code; returns the user's auth headers."""
    headers = await auth_headers(client, email, password)
    res = await client.post("/api/v1/auth/verify-email", json={"code": outbox.last_code(email)}, headers=headers)
    assert res.status_code == 200, res.text
    return headers


async def auth_headers(client, email, password=PASSWORD):
    res = await client.post("/api/v1/auth/login", data={"username": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.fixture
async def student_headers(client):
    return await auth_headers(client, STUDENT)


@pytest.fixture
async def teacher_headers(client):
    return await auth_headers(client, TEACHER)


@pytest.fixture
async def staff_headers(client):
    return await auth_headers(client, STAFF)


@pytest.fixture
async def admin_headers(client):
    return await auth_headers(client, ADMIN)


def new_opportunity(**overrides):
    body = {
        "title": "Test Backend Intern",
        "organization": "Test Org",
        "category": "internship",
        "location_type": "local",
        "province_city": "Phnom Penh",
        "description": "A test listing",
        "skills": "Python, SQL",
    }
    body.update(overrides)
    return body
