import pytest

from tests.conftest import auth_headers, verify, STUDENT, ADMIN

API = "/api/v1/auth"


async def test_health_and_root(client):
    assert (await client.get("/health")).json()["status"] == "healthy"
    assert "docs" in (await client.get("/")).json()


# --- register ---
async def test_register_new_user(client):
    res = await client.post(f"{API}/register", json={"email": "new@x.com", "password": "pw123456", "full_name": "New"})
    assert res.status_code == 200
    body = res.json()
    assert body["email"] == "new@x.com" and body["role"] == "student"
    assert "hashed_password" not in body and "password" not in body


async def test_register_duplicate_email(client):
    res = await client.post(f"{API}/register", json={"email": STUDENT, "password": "pw123456", "full_name": "Dup"})
    assert res.status_code == 400


async def test_register_invalid_email(client):
    res = await client.post(f"{API}/register", json={"email": "bad", "password": "pw123456", "full_name": "X"})
    assert res.status_code == 422


async def test_register_cannot_create_admin(client):
    res = await client.post(f"{API}/register",
                            json={"email": "eve@x.com", "password": "pw123456", "full_name": "Eve", "role": "admin"})
    assert res.status_code == 200
    body = res.json()
    assert body["role"] == "student" and body["requested_role"] is None  # admin is never requestable


# --- Sprint 2: teacher/staff need admin approval ---
def signup(role, email=None):
    return {"email": email or f"{role}-new@x.com", "password": "pw123456", "full_name": f"New {role}", "role": role}


@pytest.mark.parametrize("role", ["teacher", "staff"])
async def test_register_as_teacher_or_staff_waits_for_approval(client, role):
    body = (await client.post(f"{API}/register", json=signup(role))).json()
    assert body["role"] == "student" and body["requested_role"] == role

    # Until approved, they cannot post verified listings.
    headers = await auth_headers(client, body["email"], "pw123456")
    res = await client.post("/api/v1/opportunities", headers=headers, json={
        "title": "Sneaky", "organization": "X", "category": "job", "location_type": "local", "description": "d"})
    assert res.status_code == 403
    assert (await client.get(f"{API}/me", headers=headers)).json()["requested_role"] == role


@pytest.mark.parametrize("role", ["student", "public"])
async def test_register_self_service_roles_need_no_approval(client, role):
    body = (await client.post(f"{API}/register", json=signup(role))).json()
    assert body["role"] == role and body["requested_role"] is None


@pytest.mark.parametrize("password", ["", "short", "1234567"])
async def test_register_rejects_short_passwords(client, password):
    res = await client.post(f"{API}/register", json={**signup("student"), "password": password})
    assert res.status_code == 422


async def test_admin_sees_pending_and_approves(client, outbox, admin_headers):
    staff = (await client.post(f"{API}/register", json=signup("staff"))).json()
    (await client.post(f"{API}/register", json=signup("student"))).json()
    await verify(client, outbox, staff["email"], "pw123456")  # admins only promote verified emails

    pending = (await client.get(f"{API}/users?pending=true", headers=admin_headers)).json()
    assert [u["email"] for u in pending] == [staff["email"]]

    res = await client.put(f"{API}/users/{staff['id']}/role", json={"role": "staff"}, headers=admin_headers)
    assert res.json()["role"] == "staff" and res.json()["requested_role"] is None
    assert (await client.get(f"{API}/users?pending=true", headers=admin_headers)).json() == []

    # The approved role works on the user's next request.
    headers = await auth_headers(client, staff["email"], "pw123456")
    assert (await client.get("/api/v1/tracking/analytics", headers=headers)).status_code == 200


async def test_admin_declines_by_keeping_current_role(client, admin_headers):
    teacher = (await client.post(f"{API}/register", json=signup("teacher"))).json()
    res = await client.put(f"{API}/users/{teacher['id']}/role", json={"role": "student"}, headers=admin_headers)
    assert res.json()["role"] == "student" and res.json()["requested_role"] is None


# --- account request queue: POST /users/{id}/role-request ---
async def _decide(client, user_id, decision, headers):
    return await client.post(f"{API}/users/{user_id}/role-request", json={"decision": decision}, headers=headers)


async def test_admin_approves_role_request(client, outbox, admin_headers):
    teacher = (await client.post(f"{API}/register", json=signup("teacher"))).json()
    await verify(client, outbox, teacher["email"], "pw123456")
    res = await _decide(client, teacher["id"], "approve", admin_headers)
    assert res.status_code == 200
    assert res.json()["role"] == "teacher" and res.json()["requested_role"] is None
    assert (await client.get(f"{API}/users?pending=true", headers=admin_headers)).json() == []


async def test_admin_declines_role_request(client, admin_headers):
    staff = (await client.post(f"{API}/register", json=signup("staff"))).json()
    res = await _decide(client, staff["id"], "decline", admin_headers)
    assert res.status_code == 200
    assert res.json()["role"] == "student" and res.json()["requested_role"] is None
    assert (await client.get(f"{API}/users?pending=true", headers=admin_headers)).json() == []


async def test_role_request_decision_emails_the_user(client, outbox, admin_headers):
    teacher = (await client.post(f"{API}/register", json=signup("teacher"))).json()
    staff = (await client.post(f"{API}/register", json=signup("staff"))).json()
    await verify(client, outbox, teacher["email"], "pw123456")
    before = len(outbox.sent)
    await _decide(client, teacher["id"], "approve", admin_headers)
    await _decide(client, staff["id"], "decline", admin_headers)
    mails = outbox.sent[before:]
    assert [m["to"] for m in mails] == [teacher["email"], staff["email"]]
    assert "approved" in mails[0]["subject"].lower() and "teacher" in mails[0]["body"].lower()
    assert "not approved" in mails[1]["subject"].lower() and "staff" in mails[1]["body"].lower()


async def test_approve_needs_verified_email(client, admin_headers):
    teacher = (await client.post(f"{API}/register", json=signup("teacher"))).json()
    res = await _decide(client, teacher["id"], "approve", admin_headers)
    assert res.status_code == 400 and res.json()["detail"] == "This user has not verified their email yet"
    pending = (await client.get(f"{API}/users?pending=true", headers=admin_headers)).json()
    assert [u["id"] for u in pending] == [teacher["id"]]
    assert (await _decide(client, teacher["id"], "decline", admin_headers)).status_code == 200


async def test_role_request_decided_once(client, admin_headers):
    staff = (await client.post(f"{API}/register", json=signup("staff"))).json()
    assert (await _decide(client, staff["id"], "decline", admin_headers)).status_code == 200
    again = await _decide(client, staff["id"], "decline", admin_headers)
    assert again.status_code == 409 and again.json()["detail"] == "This user has no pending role request"
    student = (await client.get(f"{API}/users?q={STUDENT}", headers=admin_headers)).json()[0]
    assert (await _decide(client, student["id"], "approve", admin_headers)).status_code == 409


async def test_role_request_admin_only(client, student_headers, teacher_headers, staff_headers, admin_headers):
    staff = (await client.post(f"{API}/register", json=signup("staff"))).json()
    for headers in (student_headers, teacher_headers, staff_headers):
        assert (await _decide(client, staff["id"], "approve", headers)).status_code == 403
    assert (await _decide(client, staff["id"], "approve", {})).status_code == 401
    assert (await _decide(client, 999999, "approve", admin_headers)).status_code == 404
    assert (await _decide(client, staff["id"], "maybe", admin_headers)).status_code == 422
    assert (await client.get(f"{API}/users?pending=true", headers=admin_headers)).json()[0]["id"] == staff["id"]


async def test_pending_filter_is_admin_only(client, student_headers):
    assert (await client.get(f"{API}/users?pending=true", headers=student_headers)).status_code == 403


# --- login ---
async def test_login_success_returns_token_and_user(client):
    res = await client.post(f"{API}/login", data={"username": STUDENT, "password": "password123"})
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer" and body["access_token"]
    assert body["user"]["email"] == STUDENT


@pytest.mark.parametrize("username,password", [(STUDENT, "wrong"), ("nobody@x.com", "password123")])
async def test_login_bad_credentials(client, username, password):
    res = await client.post(f"{API}/login", data={"username": username, "password": password})
    assert res.status_code == 401


async def test_login_missing_fields(client):
    assert (await client.post(f"{API}/login", data={})).status_code == 422


async def test_oauth2_token_url_route_exists(client):
    res = await client.post(f"{API}/login-form", data={"username": STUDENT, "password": "password123"})
    assert res.status_code == 200


# --- me / profile ---
async def test_me_requires_token(client):
    assert (await client.get(f"{API}/me")).status_code == 401


async def test_me_with_invalid_token(client):
    res = await client.get(f"{API}/me", headers={"Authorization": "Bearer abc.def.ghi"})
    assert res.status_code == 401


async def test_me_returns_current_user(client, student_headers):
    res = await client.get(f"{API}/me", headers=student_headers)
    assert res.status_code == 200 and res.json()["email"] == STUDENT


async def test_update_profile_partial(client, student_headers):
    res = await client.put(f"{API}/profile", json={"skills": "Go, Rust"}, headers=student_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["skills"] == "Go, Rust"
    assert body["full_name"] == "Sokha Chan"  # untouched fields keep their value
    me = (await client.get(f"{API}/me", headers=student_headers)).json()
    assert me["skills"] == "Go, Rust"  # persisted


async def test_update_profile_requires_auth(client):
    assert (await client.put(f"{API}/profile", json={"skills": "x"})).status_code == 401


# --- alert settings ---
async def test_alert_settings_get_and_put(client, student_headers):
    assert (await client.get(f"{API}/alert-settings", headers=student_headers)).status_code == 200
    res = await client.put(f"{API}/alert-settings", json={"frequency": "weekly"}, headers=student_headers)
    assert res.status_code == 200 and res.json()["settings"]["frequency"] == "weekly"


async def test_alert_settings_persist(client, student_headers):
    await client.put(f"{API}/alert-settings", json={"frequency": "weekly"}, headers=student_headers)
    got = (await client.get(f"{API}/alert-settings", headers=student_headers)).json()
    assert got["frequency"] == "weekly"


# --- admin user management ---
async def test_admin_lists_users(client, admin_headers):
    res = await client.get(f"{API}/users", headers=admin_headers)
    assert res.status_code == 200 and len(res.json()) == 4


async def test_admin_filters_users_by_role_and_query(client, admin_headers):
    res = await client.get(f"{API}/users?role=teacher", headers=admin_headers)
    assert [u["role"] for u in res.json()] == ["teacher"]
    res = await client.get(f"{API}/users?q=sokha", headers=admin_headers)
    assert [u["email"] for u in res.json()] == [STUDENT]


async def test_admin_changes_role(client, admin_headers):
    users = (await client.get(f"{API}/users?role=student", headers=admin_headers)).json()
    res = await client.put(f"{API}/users/{users[0]['id']}/role", json={"role": "teacher"}, headers=admin_headers)
    assert res.status_code == 200 and res.json()["role"] == "teacher"


async def test_change_role_unknown_user(client, admin_headers):
    res = await client.put(f"{API}/users/99999/role", json={"role": "teacher"}, headers=admin_headers)
    assert res.status_code == 404


async def test_change_role_invalid_role(client, admin_headers):
    res = await client.put(f"{API}/users/1/role", json={"role": "king"}, headers=admin_headers)
    assert res.status_code == 422


async def test_last_admin_cannot_demote_self(client, admin_headers):
    me = (await client.get(f"{API}/me", headers=admin_headers)).json()
    res = await client.put(f"{API}/users/{me['id']}/role", json={"role": "student"}, headers=admin_headers)
    assert res.status_code in (400, 409)


# --- CORS comes from settings.CORS_ORIGINS ---
@pytest.mark.parametrize("origin,allowed", [("http://localhost:3000", True), ("https://evil.example", False)])
async def test_cors_preflight(client, origin, allowed):
    res = await client.options(f"{API}/me", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})
    assert (res.headers.get("access-control-allow-origin") == origin) is allowed
