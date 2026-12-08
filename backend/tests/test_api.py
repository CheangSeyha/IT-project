import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.database import init_db


@pytest.fixture(autouse=True)
async def initialize_database():
    await init_db()


@pytest.mark.asyncio
async def test_health():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/health")
        assert res.status_code == 200
        assert res.json()["status"] == "healthy"


@pytest.mark.asyncio
async def test_get_opportunities():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/opportunities")
        assert res.status_code == 200
        data = res.json()
        assert "total" in data
        assert "items" in data
        assert len(data["items"]) > 0


@pytest.mark.asyncio
async def test_filter_local_opportunities():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/opportunities?location_type=local")
        assert res.status_code == 200
        data = res.json()
        for item in data["items"]:
            assert item["location_type"] == "local"


@pytest.mark.asyncio
async def test_filter_international_opportunities():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/opportunities?location_type=international")
        assert res.status_code == 200
        data = res.json()
        for item in data["items"]:
            assert item["location_type"] == "international"


@pytest.mark.asyncio
async def test_auth_login():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post(
            "/api/v1/auth/login",
            data={"username": "student@opphub.kh", "password": "password123"}
        )
        assert res.status_code == 200
        body = res.json()
        assert "access_token" in body
        assert body["user"]["email"] == "student@opphub.kh"


@pytest.mark.asyncio
async def test_student_profile_and_alerts():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": "student@opphub.kh", "password": "password123"}
        )
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Update profile
        prof_res = await client.put(
            "/api/v1/auth/profile",
            json={"skills": "Python, FastAPI, Next.js, AI", "field_of_study": "Software Engineering"},
            headers=headers
        )
        assert prof_res.status_code == 200
        assert "Python, FastAPI, Next.js, AI" in prof_res.json()["skills"]

        # Alert settings
        alerts_res = await client.get("/api/v1/auth/alert-settings", headers=headers)
        assert alerts_res.status_code == 200
        assert alerts_res.json()["frequency"] == "daily"


@pytest.mark.asyncio
async def test_staff_analytics():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": "staff@opphub.kh", "password": "password123"}
        )
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        res = await client.get("/api/v1/tracking/analytics", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert "opportunity_views" in data
        assert "top_listing_skills" in data
        assert len(data["top_listing_skills"]) > 0


@pytest.mark.asyncio
async def test_admin_user_management():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@opphub.kh", "password": "password123"}
        )
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # List all users
        users_res = await client.get("/api/v1/auth/users", headers=headers)
        assert users_res.status_code == 200
        users = users_res.json()
        assert len(users) >= 4


@pytest.mark.asyncio
async def test_notifications_and_curated():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        notifs = await client.get("/api/v1/tracking/notifications")
        assert notifs.status_code == 200
        assert len(notifs.json()) > 0

        curated = await client.get("/api/v1/tracking/curated")
        assert curated.status_code == 200
        assert len(curated.json()) >= 1


@pytest.mark.asyncio
async def test_scraper_sources():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@opphub.kh", "password": "password123"}
        )
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        sources = await client.get("/api/v1/scrapers/sources", headers=headers)
        assert sources.status_code == 200
        data = sources.json()
        assert len(data) >= 10
        assert any(s.get("source_type") == "social_media" for s in data)

        # Filter sources by category and source_type
        filtered = await client.get(
            "/api/v1/scrapers/sources?category=scholarship&source_type=social_media",
            headers=headers,
        )
        assert filtered.status_code == 200
        for s in filtered.json():
            assert s["category"] == "scholarship"
            assert s["source_type"] == "social_media"


@pytest.mark.asyncio
async def test_admin_manual_retrieve_and_add_data():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@opphub.kh", "password": "password123"}
        )
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Admin manual retrieve from social media URL (draft mode)
        retrieve_res = await client.post(
            "/api/v1/scrapers/retrieve-manual",
            json={
                "target_url": "https://t.me/s/cambodiascholarships/9999",
                "source_type": "social_media",
                "platform_name": "Telegram",
                "category": "auto",
                "location_type": "international",
                "raw_content": "ASEAN Tech Summer Internship Fellowship 2027\nFully funded internship for CS students.",
                "auto_publish": False,
            },
            headers=headers,
        )
        assert retrieve_res.status_code == 200
        body = retrieve_res.json()
        assert body["extracted"]["category"] == "internship"
        assert "Telegram" in body["extracted"]["source_name"]

        # 2. Admin add opportunity data directly
        create_res = await client.post(
            "/api/v1/opportunities",
            json={
                "title": "Test Centralized Scholarship Program",
                "organization": "Test Foundation",
                "category": "scholarship",
                "location_type": "international",
                "country": "Japan",
                "work_format": "on_site",
                "description": "Centralized test scholarship added by admin.",
                "source_url": "https://example.org/test-scholarship",
                "source_name": "Admin Centralized Entry",
            },
            headers=headers,
        )
        assert create_res.status_code == 200
        created_id = create_res.json()["id"]
        assert create_res.json()["is_verified"] is True

        # Clean up created test opportunity
        del_res = await client.delete(f"/api/v1/opportunities/{created_id}", headers=headers)
        assert del_res.status_code == 200


@pytest.mark.asyncio
async def test_admin_create_and_delete_user():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login_res = await client.post(
            "/api/v1/auth/login",
            data={"username": "admin@opphub.kh", "password": "password123"}
        )
        token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Create user
        create_res = await client.post(
            "/api/v1/auth/users",
            json={
                "email": "new_teacher_test@opphub.kh",
                "password": "securepassword123",
                "full_name": "Test Faculty User",
                "role": "teacher",
                "field_of_study": "Software Engineering",
            },
            headers=headers,
        )
        assert create_res.status_code == 200
        uid = create_res.json()["id"]
        assert create_res.json()["role"] == "teacher"

        # Filter users by teacher role
        list_res = await client.get("/api/v1/auth/users?role=teacher", headers=headers)
        assert list_res.status_code == 200
        assert any(u["id"] == uid for u in list_res.json())

        # Delete created user
        del_res = await client.delete(f"/api/v1/auth/users/{uid}", headers=headers)
        assert del_res.status_code == 200
