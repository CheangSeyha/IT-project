from tests.conftest import auth_headers, STUDENT

API = "/api/v1/opportunities"


async def items(client, query="", headers=None):
    res = await client.get(f"{API}?page_size=100{query}", headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def test_student_gets_real_scores_and_reasons(client, student_headers):
    body = await items(client, headers=student_headers)
    by_title = {i["title"]: i for i in body["items"]}
    intern = by_title["Software Engineering Intern (Summer 2027)"]
    marketing = by_title["Digital Marketing & Content Intern"]
    assert intern["match_score"] > marketing["match_score"]
    assert "React" in intern["match_details"]["matched_skills"]
    assert all(0 <= i["match_score"] <= 100 for i in body["items"])


async def test_no_scores_for_visitors_and_staff(client, staff_headers):
    for headers in (None, staff_headers):
        body = await items(client, headers=headers)
        assert all(i["match_score"] is None and i["match_details"] is None for i in body["items"])


async def test_detail_endpoint_has_the_same_score(client, student_headers):
    listed = (await items(client, headers=student_headers))["items"][0]
    one = (await client.get(f"{API}/{listed['id']}", headers=student_headers)).json()
    assert one["match_score"] == listed["match_score"]


async def test_score_follows_profile_changes(client, student_headers):
    title = "Remote Junior Data Engineer"
    before = next(i for i in (await items(client, headers=student_headers))["items"] if i["title"] == title)
    await client.put("/api/v1/auth/profile", json={"skills": "SQL, Python, ETL, Airflow, BigQuery"}, headers=student_headers)
    after = next(i for i in (await items(client, headers=student_headers))["items"] if i["title"] == title)
    assert after["match_score"] > before["match_score"]
    assert after["match_details"]["missing_skills"] == []


async def test_high_match_filter(client, student_headers):
    all_items = (await items(client, headers=student_headers))["items"]
    body = await items(client, "&min_match=60", headers=student_headers)
    expected = sorted(i["id"] for i in all_items if i["match_score"] >= 60)
    assert sorted(i["id"] for i in body["items"]) == expected
    assert body["total"] == len(expected) > 0


async def test_high_match_filter_paginates_after_filtering(client, student_headers):
    full = await items(client, "&min_match=0", headers=student_headers)
    page1 = (await client.get(f"{API}?min_match=0&page_size=5&page=1", headers=student_headers)).json()
    page2 = (await client.get(f"{API}?min_match=0&page_size=5&page=2", headers=student_headers)).json()
    assert page1["total"] == page2["total"] == full["total"]
    assert [i["id"] for i in page1["items"] + page2["items"]] == [i["id"] for i in full["items"]][:10]


async def test_high_match_filter_without_a_profile_matches_nothing(client):
    body = await items(client, "&min_match=60")
    assert body["total"] == 0 and body["items"] == []


async def test_min_match_must_be_a_percentage(client, student_headers):
    assert (await client.get(f"{API}?min_match=101", headers=student_headers)).status_code == 422


async def test_education_level_filter(client):
    post = await items(client, "&education_level=Postgraduate")
    titles = {i["title"] for i in post["items"]}
    assert "Chevening Master's Scholarship 2027" in titles
    assert "Software Engineering Intern (Summer 2027)" not in titles
    # "Open to all" listings show up for every level
    assert "Cambodia AI & Cloud Fundamentals Bootcamp" in titles
    assert post["total"] == len(post["items"])

    undergrad = {i["title"] for i in (await items(client, "&education_level=Undergraduate"))["items"]}
    assert "Software Engineering Intern (Summer 2027)" in undergrad
    assert "Chevening Master's Scholarship 2027" not in undergrad


async def test_education_level_combines_with_other_filters(client):
    body = await items(client, "&education_level=Undergraduate&category=internship")
    assert body["items"] and all(i["category"] == "internship" for i in body["items"])


async def test_unknown_education_level_is_rejected(client):
    res = await client.get(f"{API}?education_level=Wizard")
    assert res.status_code == 422 and "Unknown education level" in res.json()["detail"]
