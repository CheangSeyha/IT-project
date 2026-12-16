"""New-listing email alerts (services/alerts.py, POST /alerts/run)."""
from datetime import datetime, timedelta

from sqlalchemy import update

from app.core.database import async_session_maker
from app.models.user import AlertSettings, User
from app.services.alerts import send_due_alerts
from tests.conftest import STUDENT, auth_headers, new_opportunity, register

API = "/api/v1"
MATCHING_INTERNSHIP = new_opportunity(title="Python Data Intern", skills="Python, SQL")


async def save_settings(client, headers, **overrides):
    body = {"frequency": "instant", "email_enabled": True, "job_alerts": True, "scholarship_alerts": True, **overrides}
    res = await client.put(f"{API}/auth/alert-settings", json=body, headers=headers)
    assert res.status_code == 200, res.text


async def start_clock(email=STUDENT):
    """Pretend the last alert went out just now, so only listings posted after this count as new."""
    async with async_session_maker() as db:
        user_id = (await db.execute(User.__table__.select().where(User.email == email))).first().id
        await db.execute(
            update(AlertSettings).where(AlertSettings.user_id == user_id)
            .values(last_email_alert_at=datetime.utcnow())
        )
        await db.commit()


async def post(client, headers, **body):
    res = await client.post(f"{API}/opportunities", json=new_opportunity(**body), headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


def mails_to(outbox, email):
    return [m for m in outbox.sent if m["to"] == email]


async def test_no_alert_settings_means_no_email(client, outbox, admin_headers):
    await post(client, admin_headers, **MATCHING_INTERNSHIP)
    result = await send_due_alerts(async_session_maker)
    assert result.checked == 0 and mails_to(outbox, STUDENT) == []


async def test_matching_listing_is_emailed_once(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers)
    await start_clock()
    opp = await post(client, admin_headers, **MATCHING_INTERNSHIP)

    result = await send_due_alerts(async_session_maker)
    assert (result.emailed, result.listings_sent) == (1, 1)
    [mail] = mails_to(outbox, STUDENT)
    assert "1 new listing matches" in mail["subject"]
    assert "Python Data Intern" in mail["body"] and f"/opportunities/{opp['id']}" in mail["body"]
    assert "% match" in mail["body"] and "/profile" in mail["body"]

    # Nothing new since: no second email.
    result = await send_due_alerts(async_session_maker)
    assert result.emailed == 0 and len(mails_to(outbox, STUDENT)) == 1


async def test_job_that_does_not_match_the_profile_is_left_out(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers)
    await start_clock()
    await post(client, admin_headers, title="Welder", category="job", skills="Welding, Carpentry, Plumbing")
    result = await send_due_alerts(async_session_maker)
    assert result.skipped_nothing_new == 1 and mails_to(outbox, STUDENT) == []


async def test_scholarships_are_sent_whatever_the_score(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers, job_alerts=False)
    await start_clock()
    await post(client, admin_headers, **MATCHING_INTERNSHIP)  # job alerts off: left out
    await post(client, admin_headers, title="Art History Scholarship", category="scholarship", skills="Painting")
    await send_due_alerts(async_session_maker)
    [mail] = mails_to(outbox, STUDENT)
    assert "Art History Scholarship" in mail["body"] and "Python Data Intern" not in mail["body"]


async def test_scholarship_alerts_off(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers, scholarship_alerts=False)
    await start_clock()
    await post(client, admin_headers, title="Some Scholarship", category="scholarship")
    await send_due_alerts(async_session_maker)
    assert mails_to(outbox, STUDENT) == []


async def test_email_turned_off(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers, email_enabled=False)
    await start_clock()
    await post(client, admin_headers, **MATCHING_INTERNSHIP)
    result = await send_due_alerts(async_session_maker)
    assert result.checked == 0 and mails_to(outbox, STUDENT) == []


async def test_closed_listings_are_left_out(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers)
    await start_clock()
    past = (datetime.utcnow() - timedelta(days=2)).isoformat()
    await post(client, admin_headers, **{**MATCHING_INTERNSHIP, "deadline": past})
    await send_due_alerts(async_session_maker)
    assert mails_to(outbox, STUDENT) == []


async def test_daily_waits_a_day_between_emails(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers, frequency="daily")
    await start_clock()
    # The clock just started: a daily alert is not due for another day.
    await post(client, admin_headers, **MATCHING_INTERNSHIP)
    assert (await send_due_alerts(async_session_maker)).checked == 0

    tomorrow = datetime.utcnow() + timedelta(days=1, minutes=1)
    result = await send_due_alerts(async_session_maker, now=tomorrow)
    assert result.emailed == 1 and len(mails_to(outbox, STUDENT)) == 1


async def test_failed_send_is_tried_again(client, outbox, student_headers, admin_headers):
    await save_settings(client, student_headers)
    await start_clock()
    await post(client, admin_headers, **MATCHING_INTERNSHIP)

    outbox.fail = True
    result = await send_due_alerts(async_session_maker)
    assert (result.emailed, result.failed) == (0, 1)

    outbox.fail = False
    result = await send_due_alerts(async_session_maker)
    assert result.emailed == 1 and "Python Data Intern" in mails_to(outbox, STUDENT)[0]["body"]


async def test_unverified_students_get_nothing(client, outbox, admin_headers):
    email = "new.student@example.com"
    await register(client, email, role="student")
    headers = await auth_headers(client, email)
    await save_settings(client, headers)
    outbox.sent.clear()  # drop the sign-up code email
    await post(client, admin_headers, **MATCHING_INTERNSHIP)
    await send_due_alerts(async_session_maker)
    assert mails_to(outbox, email) == []


async def test_only_admin_can_send_alerts_now(client, outbox, student_headers, admin_headers):
    assert (await client.post(f"{API}/alerts/run", headers=student_headers)).status_code == 403
    assert (await client.post(f"{API}/alerts/run")).status_code == 401

    await save_settings(client, student_headers)
    await start_clock()
    await post(client, admin_headers, **MATCHING_INTERNSHIP)
    res = await client.post(f"{API}/alerts/run", headers=admin_headers)
    assert res.status_code == 200 and res.json()["emailed"] == 1
    assert len(mails_to(outbox, STUDENT)) == 1
