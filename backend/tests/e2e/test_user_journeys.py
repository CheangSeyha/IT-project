import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
import pytest

from tests.pdf_helpers import text_pdf

pytestmark = pytest.mark.e2e
BACKEND_DIR = Path(__file__).resolve().parents[2]


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="module")
def server():
    port = _free_port()
    tmp = tempfile.mkdtemp(prefix="opphub-e2e-")
    db = os.path.join(tmp, "e2e.db")
    # No SMTP: the dev server writes each email to EMAIL_DEV_OUTBOX_DIR/outbox.jsonl instead.
    env = {**os.environ, "DATABASE_URL": f"sqlite+aiosqlite:///{db}", "SECRET_KEY": "e2e-secret",
           "SMTP_HOST": "", "EMAIL_DEV_OUTBOX_DIR": tmp}
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=BACKEND_DIR, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
    )
    base = f"http://127.0.0.1:{port}"
    for _ in range(100):  # wait up to ~20 s for startup + seeding
        try:
            if httpx.get(f"{base}/health", timeout=1).status_code == 200:
                break
        except httpx.HTTPError:
            pass
        if proc.poll() is not None:
            pytest.fail("server exited early:\n" + proc.stdout.read().decode())
        time.sleep(0.2)
    else:
        proc.kill()
        pytest.fail("server did not start")
    yield {"base": base, "outbox": Path(tmp) / "outbox.jsonl"}
    proc.terminate()
    proc.wait(timeout=10)


@pytest.fixture
def http(server):
    with httpx.Client(base_url=f"{server['base']}/api/v1", timeout=10) as c:
        yield c


def emailed_code(server, email):
    """The newest verification code the server 'sent' to this address."""
    mails = [json.loads(line) for line in server["outbox"].read_text().splitlines()]
    body = next(m["body"] for m in reversed(mails) if m["to"] == email)
    return re.search(r"\b(\d{6})\b", body).group(1)


def verify_email(http, server, headers, email):
    r = http.post("/auth/verify-email", json={"code": emailed_code(server, email)}, headers=headers)
    assert r.status_code == 200, r.text


def login(http, email, password="password123"):
    r = http.post("/auth/login", data={"username": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_server_is_up_and_docs_served(server):
    assert httpx.get(f"{server['base']}/health").json()["status"] == "healthy"
    assert httpx.get(f"{server['base']}/openapi.json").status_code == 200


def test_public_visitor_searches_without_account(http):
    res = http.get("/opportunities", params={"location_type": "international", "category": "scholarship"})
    assert res.status_code == 200
    items = res.json()["items"]
    assert items
    detail = http.get(f"/opportunities/{items[0]['id']}").json()
    assert detail["title"] == items[0]["title"] and detail["is_bookmarked"] is False
    # but cannot use personal features
    assert http.get("/tracking/bookmarks").status_code == 401


def test_new_student_journey(http, server):
    """US-15: register -> verify email -> upload CV -> profile -> search -> bookmark -> track application."""
    email = f"e2e-{time.time_ns()}@student.kh"
    reg = http.post("/auth/register", json={"email": email, "password": "Str0ngPass!", "full_name": "E2E Student"})
    assert reg.status_code == 200 and reg.json()["role"] == "student"
    assert reg.json()["verification_sent"] is True and reg.json()["email_verified"] is False
    h = login(http, email, "Str0ngPass!")

    blocked = http.post("/tracking/bookmarks/1", headers=h)
    assert blocked.status_code == 403  # browse only until the email is verified
    verify_email(http, server, h, email)

    cv = http.post("/auth/cv", headers=h,
                   files={"file": ("cv.pdf", text_pdf("E2E Student CV", "Python, FastAPI and Docker"), "application/pdf")})
    assert cv.status_code == 200, cv.text
    assert {"Python", "FastAPI", "Docker"} <= set(cv.json()["suggested_skills"])

    assert http.get("/auth/me", headers=h).json()["email"] == email
    prof = http.put("/auth/profile", json={"skills": "Python, FastAPI", "field_of_study": "CS"}, headers=h)
    assert prof.json()["skills"] == "Python, FastAPI"

    found = http.get("/opportunities", params={"q": "python"}, headers=h).json()["items"]
    assert found
    opp_id = found[0]["id"]

    assert http.post(f"/tracking/bookmarks/{opp_id}", headers=h).json()["bookmarked"] is True
    assert http.get(f"/opportunities/{opp_id}", headers=h).json()["is_bookmarked"] is True
    assert [o["id"] for o in http.get("/tracking/bookmarks", headers=h).json()] == [opp_id]

    assert http.post(f"/tracking/bookmarks/{opp_id}", headers=h).json()["bookmarked"] is False
    assert http.get("/tracking/bookmarks", headers=h).json() == []


def test_teacher_post_is_reviewed_before_students_see_it(http):
    """PR-13: teacher posts -> hidden from students -> admin approves -> students find it."""
    t = login(http, "teacher@opphub.kh")
    opp = http.post("/opportunities", headers=t, json={
        "title": "E2E Capstone Lab Assistant", "organization": "Faculty", "category": "school_work",
        "location_type": "local", "description": "Help in the lab"}).json()
    assert opp["review_status"] == "pending" and opp["is_verified"] is False

    s = login(http, "student@opphub.kh")
    found = lambda: [o["id"] for o in
                     http.get("/opportunities", params={"q": "E2E Capstone"}, headers=s).json()["items"]]
    assert opp["id"] not in found()
    assert http.get(f"/opportunities/{opp['id']}", headers=s).status_code == 404

    a = login(http, "admin@opphub.kh")
    assert opp["id"] in [o["id"] for o in http.get("/opportunities/pending", headers=a).json()]
    res = http.post(f"/opportunities/{opp['id']}/review", json={"decision": "approve"}, headers=a)
    assert res.status_code == 200 and res.json()["review_status"] == "approved"
    assert opp["id"] in found()
    # student may not delete it
    assert http.delete(f"/opportunities/{opp['id']}", headers=s).status_code == 403

    assert http.delete(f"/opportunities/{opp['id']}", headers=t).status_code == 200
    assert http.get(f"/opportunities/{opp['id']}").status_code == 404


def test_teacher_request_is_approved_by_admin(http, server):
    """RQ-10: sign up as teacher -> verify -> admin sees the request -> approves -> teacher routes open."""
    email = f"e2e-{time.time_ns()}@teacher.kh"
    reg = http.post("/auth/register", json={"email": email, "password": "Str0ngPass!",
                                             "full_name": "E2E Teacher", "role": "teacher"}).json()
    assert reg["role"] == "student" and reg["requested_role"] == "teacher"
    h = login(http, email, "Str0ngPass!")
    verify_email(http, server, h, email)
    assert http.get("/opportunities/mine", headers=h).status_code == 403

    a = login(http, "admin@opphub.kh")
    assert any(n["type"] == "request" for n in http.get("/tracking/notifications", headers=a).json())
    assert reg["id"] in [u["id"] for u in http.get("/auth/users", params={"pending": True}, headers=a).json()]
    res = http.post(f"/auth/users/{reg['id']}/role-request", json={"decision": "approve"}, headers=a)
    assert res.status_code == 200 and res.json()["role"] == "teacher"

    assert http.get("/auth/me", headers=h).json()["role"] == "teacher"
    assert http.get("/opportunities/mine", headers=h).status_code == 200


def test_staff_views_analytics(http):
    h = login(http, "staff@opphub.kh")
    data = http.get("/tracking/analytics", headers=h).json()
    assert data["verified_postings"] >= 1 and data["top_listing_skills"]
    assert http.get("/scrapers/sources", headers=h).status_code == 403  # admin only


def test_admin_manages_users_and_crawlers(http, server):
    a = login(http, "admin@opphub.kh")
    email = f"e2e-promote-{time.time_ns()}@x.kh"
    uid = http.post("/auth/register", json={"email": email, "password": "Pass12345", "full_name": "P"}).json()["id"]
    assert http.put(f"/auth/users/{uid}/role", json={"role": "staff"}, headers=a).status_code == 400  # not verified
    verify_email(http, server, login(http, email, "Pass12345"), email)

    assert http.put(f"/auth/users/{uid}/role", json={"role": "staff"}, headers=a).json()["role"] == "staff"
    promoted = login(http, email, "Pass12345")
    assert http.get("/tracking/analytics", headers=promoted).status_code == 200  # new role works immediately

    src = http.post("/scrapers/sources", headers=a,
                    json={"name": "E2E Board", "target_url": "https://example.com", "category": "job"}).json()
    run = http.post(f"/scrapers/sources/{src['id']}/run", headers=a).json()
    assert run["source_name"] == "E2E Board"
    metrics = http.get("/scrapers/health-metrics", headers=a).json()
    assert metrics["recent_logs"][0]["id"] == run["id"]
    assert http.delete(f"/scrapers/sources/{src['id']}", headers=a).status_code == 200


def test_visitor_cannot_become_admin(http):
    email = f"e2e-eve-{time.time_ns()}@x.kh"
    reg = http.post("/auth/register", json={"email": email, "password": "Eve12345", "full_name": "Eve", "role": "admin"})
    assert reg.status_code == 200 and reg.json()["role"] == "student"
    assert http.get("/auth/users", headers=login(http, email, "Eve12345")).status_code == 403
