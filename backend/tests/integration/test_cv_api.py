"""CV upload -> skill suggestions. Test plan: docs/testing/student-verify-cv-test-plan.md (US-10, US-11, US-13, US-14)."""
from tests.pdf_helpers import blank_pdf, encrypted_pdf, text_pdf

AUTH = "/api/v1/auth"


async def upload(client, headers, data, name="my cv.pdf"):
    return await client.post(f"{AUTH}/cv", files={"file": (name, data, "application/pdf")}, headers=headers)


# US-10
async def test_upload_cv_suggests_skills(client, student_headers):
    # The seeded student already lists: Python, React, TypeScript, SQL.
    pdf = text_pdf("Sokha Chan - Curriculum Vitae", "Skills: python, React, Postgres, Java, Docker")
    res = await upload(client, student_headers, pdf)
    assert res.status_code == 200, res.text
    body = res.json()

    assert {"Python", "React", "PostgreSQL", "Java", "Docker"} <= set(body["suggested_skills"])
    assert "JavaScript" not in body["suggested_skills"]
    assert set(body["new_skills"]) == set(body["suggested_skills"]) - {"Python", "React"}
    assert body["cv_filename"] == "my cv.pdf" and body["pages"] == 1 and body["cv_uploaded_at"]

    me = (await client.get(f"{AUTH}/me", headers=student_headers)).json()
    assert me["cv_filename"] == "my cv.pdf"
    assert "PostgreSQL" in me["cv_skills"]
    assert me["skills"] == "Python, React, TypeScript, SQL"  # suggestions only: profile untouched


async def test_second_upload_replaces_the_first(client, student_headers):
    await upload(client, student_headers, text_pdf("Skills: Docker containers"), name="old.pdf")
    await upload(client, student_headers, text_pdf("Skills: Kubernetes clusters"), name="new.pdf")
    me = (await client.get(f"{AUTH}/me", headers=student_headers)).json()
    assert me["cv_filename"] == "new.pdf" and me["cv_skills"] == "Kubernetes"


async def test_filename_is_cleaned(client, student_headers):
    res = await upload(client, student_headers, text_pdf("Skills: Python programming"), name="../../etc/evil.pdf")
    assert res.status_code == 200
    assert res.json()["cv_filename"] == "evil.pdf"

    from app.api.v1.auth import _clean_filename
    assert _clean_filename("C:\\Users\\me\\my\x00 cv.pdf") == "my cv.pdf"
    assert _clean_filename("") == "cv.pdf"
    assert len(_clean_filename("a" * 400 + ".pdf")) == 255


# US-11
async def test_bad_files_are_rejected_clearly(client, student_headers):
    not_pdf = await upload(client, student_headers, b"PK\x03\x04 this is a zip, not a pdf")
    assert not_pdf.status_code == 400 and "PDF" in not_pdf.json()["detail"]

    too_big = await upload(client, student_headers, b"%PDF-1.4\n" + b"0" * 5_000_000)
    assert too_big.status_code == 413

    broken = await upload(client, student_headers, b"%PDF-1.4\nthis is not really a pdf")
    assert broken.status_code == 400 and "read" in broken.json()["detail"]

    scanned = await upload(client, student_headers, blank_pdf())
    assert scanned.status_code == 400 and "text" in scanned.json()["detail"]

    locked = await upload(client, student_headers, encrypted_pdf("Python"))
    assert locked.status_code == 400 and "password" in locked.json()["detail"].lower()

    # A real PDF wins even with an odd name: the bytes decide, not the extension.
    renamed = await upload(client, student_headers, text_pdf("Skills: Python programming"), name="cv.txt")
    assert renamed.status_code == 200

    me = (await client.get(f"{AUTH}/me", headers=student_headers)).json()
    assert me["cv_filename"] == "cv.txt"  # only the good upload was saved


async def test_cv_needs_sign_in(client):
    assert (await client.post(f"{AUTH}/cv", files={"file": ("cv.pdf", text_pdf("x"), "application/pdf")})).status_code == 401
    assert (await client.delete(f"{AUTH}/cv")).status_code == 401


# US-13
async def test_confirmed_cv_skills_raise_match_score(client, student_headers):
    title = "Remote Junior Data Engineer"

    async def score():
        items = (await client.get("/api/v1/opportunities?page_size=100", headers=student_headers)).json()["items"]
        return next(i["match_score"] for i in items if i["title"] == title)

    before = await score()
    found = (await upload(client, student_headers, text_pdf("ETL pipelines with Airflow and BigQuery"))).json()
    assert {"ETL", "Airflow", "BigQuery"} <= set(found["new_skills"])
    assert await score() == before  # uploading alone changes nothing

    me = (await client.get(f"{AUTH}/me", headers=student_headers)).json()
    merged = ", ".join([me["skills"], *found["new_skills"]])
    await client.put(f"{AUTH}/profile", json={"skills": merged}, headers=student_headers)
    assert await score() > before


# US-14
async def test_remove_cv_clears_fields_only(client, student_headers):
    await upload(client, student_headers, text_pdf("Skills: Docker containers"))
    res = await client.delete(f"{AUTH}/cv", headers=student_headers)
    assert res.status_code == 200

    me = (await client.get(f"{AUTH}/me", headers=student_headers)).json()
    assert me["cv_filename"] is None and me["cv_skills"] is None and me["cv_uploaded_at"] is None
    assert me["skills"] == "Python, React, TypeScript, SQL"

    assert (await client.delete(f"{AUTH}/cv", headers=student_headers)).status_code == 200  # idempotent


async def test_logs_hold_no_personal_data(client, student_headers, caplog):
    caplog.set_level("DEBUG")
    await upload(client, student_headers, text_pdf("Python", "Phone 012345678 Secretstreet"), name="sokha-private.pdf")
    app_logs = " ".join(r.getMessage() for r in caplog.records if r.name.startswith("app."))
    assert "cv.uploaded" in app_logs
    for secret in ("Secretstreet", "012345678", "sokha-private", "Python"):
        assert secret not in app_logs
