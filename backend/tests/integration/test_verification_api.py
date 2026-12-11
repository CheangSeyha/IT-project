"""Email verification at sign-up. Test plan: docs/testing/student-verify-cv-test-plan.md (US-01..US-08)."""
import asyncio
import re
from datetime import datetime, timedelta

from sqlalchemy import select, update

from app.core.database import async_session_maker
from app.models.email_verification import EmailVerification
from app.models.user import User
from tests.conftest import auth_headers, register, verify, ADMIN
from tests.pdf_helpers import text_pdf

AUTH = "/api/v1/auth"
TRACK = "/api/v1/tracking"
NOT_VERIFIED = "Please verify your email to use this feature"


async def _code_row(email):
    async with async_session_maker() as s:
        user = (await s.execute(select(User).where(User.email == email))).scalar_one()
        return await s.get(EmailVerification, user.id)


async def _shift_code_row(email, **changes):
    async with async_session_maker() as s:
        user_id = (await s.execute(select(User.id).where(User.email == email))).scalar_one()
        await s.execute(update(EmailVerification).where(EmailVerification.user_id == user_id).values(**changes))
        await s.commit()


def _wrong(code):
    return f"{(int(code) + 1) % 1_000_000:06d}"


# US-01
async def test_register_sends_a_code(client, outbox):
    body = await register(client, "new@uni.kh")
    assert body["email_verified"] is False and body["verification_sent"] is True

    assert [m["to"] for m in outbox.sent] == ["new@uni.kh"]
    code = outbox.last_code("new@uni.kh")
    assert re.fullmatch(r"\d{6}", code)

    row = await _code_row("new@uni.kh")
    assert row is not None and row.attempts == 0
    assert code not in row.code_hash and len(row.code_hash) == 64  # an HMAC hash, never the code itself


# US-02
async def test_correct_code_verifies_once(client, outbox):
    await register(client, "new@uni.kh")
    headers = await auth_headers(client, "new@uni.kh")
    code = outbox.last_code("new@uni.kh")

    res = await client.post(f"{AUTH}/verify-email", json={"code": code}, headers=headers)
    assert res.status_code == 200, res.text
    assert res.json()["email_verified"] is True and res.json()["user"]["email_verified"] is True
    assert (await client.get(f"{AUTH}/me", headers=headers)).json()["email_verified"] is True
    assert await _code_row("new@uni.kh") is None  # the used code is gone

    again = await client.post(f"{AUTH}/verify-email", json={"code": code}, headers=headers)
    assert again.status_code == 200 and again.json()["email_verified"] is True  # a no-op, not an error

    assert (await client.post(f"{AUTH}/verify-email", json={"code": code})).status_code == 401


# US-03
async def test_resend_cooldown_and_new_code_replaces_old(client, outbox):
    await register(client, "new@uni.kh")
    headers = await auth_headers(client, "new@uni.kh")
    old_code = outbox.last_code("new@uni.kh")

    too_soon = await client.post(f"{AUTH}/resend-code", headers=headers)
    assert too_soon.status_code == 429
    assert 0 < int(too_soon.headers["Retry-After"]) <= 60
    assert len(outbox.sent) == 1

    await _shift_code_row("new@uni.kh", last_sent_at=datetime.utcnow() - timedelta(seconds=61))
    res = await client.post(f"{AUTH}/resend-code", headers=headers)
    assert res.status_code == 200 and res.json()["sent"] is True
    new_code = outbox.last_code("new@uni.kh")
    assert len(outbox.sent) == 2

    if new_code != old_code:  # a 1-in-a-million clash would make this check meaningless
        stale = await client.post(f"{AUTH}/verify-email", json={"code": old_code}, headers=headers)
        assert stale.status_code == 400
    ok = await client.post(f"{AUTH}/verify-email", json={"code": new_code}, headers=headers)
    assert ok.status_code == 200

    done = await client.post(f"{AUTH}/resend-code", headers=headers)
    assert done.status_code == 200 and done.json() == {"sent": False, "already_verified": True, "retry_after": 0}


# US-04
async def test_wrong_code_limit_and_expiry(client, outbox):
    await register(client, "new@uni.kh")
    headers = await auth_headers(client, "new@uni.kh")
    code = outbox.last_code("new@uni.kh")

    for left in (4, 3, 2, 1, 0):
        res = await client.post(f"{AUTH}/verify-email", json={"code": _wrong(code)}, headers=headers)
        assert res.status_code == 400
        assert f"{left} tries left" in res.json()["detail"]
    locked = await client.post(f"{AUTH}/verify-email", json={"code": code}, headers=headers)
    assert locked.status_code == 400 and "new code" in locked.json()["detail"]

    # An expired code fails even when it is right.
    await register(client, "late@uni.kh")
    late = await auth_headers(client, "late@uni.kh")
    await _shift_code_row("late@uni.kh", expires_at=datetime.utcnow() - timedelta(seconds=1))
    res = await client.post(f"{AUTH}/verify-email", json={"code": outbox.last_code("late@uni.kh")}, headers=late)
    assert res.status_code == 400 and "new code" in res.json()["detail"]

    bad_shape = await client.post(f"{AUTH}/verify-email", json={"code": "12ab"}, headers=late)
    assert bad_shape.status_code == 422


async def test_parallel_guesses_capped(client, outbox):
    await register(client, "new@uni.kh")
    headers = await auth_headers(client, "new@uni.kh")
    wrong = _wrong(outbox.last_code("new@uni.kh"))
    results = await asyncio.gather(*[
        client.post(f"{AUTH}/verify-email", json={"code": wrong}, headers=headers) for _ in range(10)
    ])
    assert all(r.status_code == 400 for r in results)
    assert (await _code_row("new@uni.kh")).attempts <= 5


# US-05
async def test_unverified_user_can_only_browse(client, outbox):
    await register(client, "new@uni.kh", skills="Python, SQL", field_of_study="Computer Science")
    headers = await auth_headers(client, "new@uni.kh")

    catalogue = await client.get("/api/v1/opportunities?page_size=5", headers=headers)
    assert catalogue.status_code == 200
    assert all(i["match_score"] is None for i in catalogue.json()["items"])

    blocked = [
        await client.get(f"{TRACK}/bookmarks", headers=headers),
        await client.post(f"{TRACK}/bookmarks/1", headers=headers),
        await client.get(f"{TRACK}/applications", headers=headers),
        await client.post(f"{TRACK}/applications", json={"opportunity_id": 1}, headers=headers),
        await client.put(f"{TRACK}/applications/1", json={"status": "applied"}, headers=headers),
        await client.delete(f"{TRACK}/applications/1", headers=headers),
        await client.post(f"{AUTH}/cv", files={"file": ("cv.pdf", text_pdf("Python"), "application/pdf")},
                          headers=headers),
    ]
    for res in blocked:
        assert res.status_code == 403, res.request.url
        assert res.json()["detail"] == NOT_VERIFIED

    await verify(client, outbox, "new@uni.kh")
    assert (await client.post(f"{TRACK}/bookmarks/1", headers=headers)).json()["bookmarked"] is True
    scored = (await client.get("/api/v1/opportunities?page_size=5", headers=headers)).json()["items"]
    assert any(i["match_score"] is not None for i in scored)


# US-06
async def test_admin_promotes_only_verified_users(client, outbox, admin_headers):
    user = await register(client, "teach@uni.kh", role="teacher")
    assert user["role"] == "student" and user["requested_role"] == "teacher"

    url = f"{AUTH}/users/{user['id']}/role"
    refused = await client.put(url, json={"role": "teacher"}, headers=admin_headers)
    assert refused.status_code == 400 and "verified" in refused.json()["detail"]

    listed = (await client.get(f"{AUTH}/users?q=teach@uni.kh", headers=admin_headers)).json()
    assert listed[0]["email_verified"] is False

    await verify(client, outbox, "teach@uni.kh")
    ok = await client.put(url, json={"role": "teacher"}, headers=admin_headers)
    assert ok.status_code == 200 and ok.json()["role"] == "teacher"

    # Demoting never needs verification.
    other = await register(client, "plain@uni.kh")
    demote = await client.put(f"{AUTH}/users/{other['id']}/role", json={"role": "public"}, headers=admin_headers)
    assert demote.status_code == 200


# US-08
async def test_register_survives_smtp_failure(client, outbox):
    outbox.fail = True
    body = await register(client, "new@uni.kh")
    assert body["verification_sent"] is False
    headers = await auth_headers(client, "new@uni.kh")  # the account exists

    resend_down = await client.post(f"{AUTH}/resend-code", headers=headers)
    assert resend_down.status_code == 503

    outbox.fail = False
    res = await client.post(f"{AUTH}/resend-code", headers=headers)  # no cooldown was used up
    assert res.status_code == 200 and res.json()["sent"] is True
    await verify(client, outbox, "new@uni.kh")


async def test_seeded_accounts_are_verified(client):
    me = (await client.get(f"{AUTH}/me", headers=await auth_headers(client, ADMIN))).json()
    assert me["email_verified"] is True


async def test_no_code_in_logs_in_production(client, monkeypatch, caplog):
    from app.core.config import settings
    from app.services import email_verification
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "SMTP_HOST", "")
    monkeypatch.setattr(email_verification, "_new_code", lambda: "424242")
    caplog.set_level("DEBUG")
    body = await register(client, "new@uni.kh")
    assert body["verification_sent"] is False  # no mail server: nothing is sent, nothing is leaked
    app_logs = " ".join(r.getMessage() for r in caplog.records if r.name.startswith("app."))
    assert "verification.send_failed" in app_logs
    assert "424242" not in app_logs and "new@uni.kh" not in app_logs
