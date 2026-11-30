from tests.crawler_fakes import RSS


async def test_success_rate_comes_from_run_logs(client, admin_headers, fake_web):
    fake_web.add("https://example.com", RSS, "application/rss+xml")
    src = (await client.post("/api/v1/scrapers/sources", headers=admin_headers,
                             json={"name": "Rate Board", "target_url": "https://example.com", "category": "job"})).json()
    sources = {s["name"]: s for s in (await client.get("/api/v1/scrapers/sources", headers=admin_headers)).json()}
    assert sources["Rate Board"]["runs"] == 0 and sources["Rate Board"]["success_rate"] is None

    await client.post(f"/api/v1/scrapers/sources/{src['id']}/run", headers=admin_headers)
    sources = {s["name"]: s for s in (await client.get("/api/v1/scrapers/sources", headers=admin_headers)).json()}
    assert sources["Rate Board"]["runs"] == 1 and sources["Rate Board"]["success_rate"] == 100.0

    fake_web.fail("https://example.com", "HTTP 503")  # a failing run counts against the rate
    await client.post(f"/api/v1/scrapers/sources/{src['id']}/run", headers=admin_headers)
    sources = {s["name"]: s for s in (await client.get("/api/v1/scrapers/sources", headers=admin_headers)).json()}
    assert sources["Rate Board"]["runs"] == 2 and sources["Rate Board"]["success_rate"] == 50.0
