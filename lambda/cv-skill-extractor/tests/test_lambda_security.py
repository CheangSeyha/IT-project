"""Security & defensive boundary tests for opphub-cv-skill-extractor Lambda."""
from __future__ import annotations

import hashlib
import hmac
import importlib.util
import io
import json
import sys
from pathlib import Path

import pytest

LAMBDA_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = Path(__file__).resolve().parents[3] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from tests.pdf_helpers import text_pdf  # noqa: E402

spec = importlib.util.spec_from_file_location("cv_lambda_sec", LAMBDA_DIR / "lambda_function.py")
assert spec and spec.loader
cv_lambda = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cv_lambda)


class FakeS3:
    def __init__(self, initial: dict[tuple[str, str], bytes] | None = None):
        self.objects: dict[tuple[str, str], bytes] = dict(initial or {})
        self.calls: list[tuple[str, str, str]] = []

    def get_object(self, Bucket: str, Key: str) -> dict:
        self.calls.append(("get_object", Bucket, Key))
        return {"Body": io.BytesIO(self.objects[(Bucket, Key)])}

    def put_object(self, Bucket: str, Key: str, Body: bytes, **kwargs) -> dict:
        self.calls.append(("put_object", Bucket, Key))
        self.objects[(Bucket, Key)] = Body
        return {"ETag": "mock-etag"}

    def delete_object(self, Bucket: str, Key: str) -> dict:
        self.calls.append(("delete_object", Bucket, Key))
        self.objects.pop((Bucket, Key), None)
        return {}


def _event(key: str, size: int = 1024, bucket: str = "opphub-cv-uploads-test") -> dict:
    return {
        "Records": [{
            "eventName": "ObjectCreated:Put",
            "s3": {"bucket": {"name": bucket}, "object": {"key": key, "size": size}},
        }]
    }


def test_spoofed_small_event_size_still_blocked_by_body_cap():
    bucket = "opphub-cv-uploads-test"
    key = "incoming/42/spoofed.pdf"
    oversized = b"%PDF-1.4\n" + b"0" * 5_000_000
    s3 = FakeS3({(bucket, key): oversized})

    res = cv_lambda.lambda_handler(_event(key, size=100, bucket=bucket), s3_client=s3)
    assert res["results"][0]["error_reason"] == "too_large"
    assert (bucket, key) not in s3.objects  # deleted in finally


@pytest.mark.parametrize("bad_key", [
    "processed/42/out.pdf",
    "incoming/42/script.exe",
    "incoming/42/cv.pdf.json",
    "other/incoming/42/cv.pdf",
])
def test_non_incoming_or_non_pdf_keys_skipped_with_zero_s3_calls(bad_key):
    s3 = FakeS3()
    res = cv_lambda.lambda_handler(_event(bad_key), s3_client=s3)
    assert res["results"][0]["status"] == "skipped"
    assert s3.calls == []


def test_logs_and_output_json_contain_no_raw_cv_pii(caplog):
    caplog.set_level("INFO")
    bucket = "opphub-cv-uploads-test"
    key = "incoming/42/pii-check.pdf"
    pdf = text_pdf(
        "Sokha SecretName",
        "Phone: +855-99-888-777 Email: private.student@example.kh Address: Street 271 Phnom Penh Skills: Python, SQL",
    )
    s3 = FakeS3({(bucket, key): pdf})

    cv_lambda.lambda_handler(_event(key, len(pdf), bucket), s3_client=s3)
    out_raw = s3.objects[(bucket, "processed/42/pii-check.json")].decode("utf-8")
    logs = " ".join(r.getMessage() for r in caplog.records)

    for secret in ("SecretName", "888-777", "private.student", "Street 271"):
        assert secret not in out_raw
        assert secret not in logs
    assert json.loads(out_raw)["suggested_skills"] == ["Python", "SQL"]


def test_callback_hmac_signature_matches_exact_payload(monkeypatch):
    captured = {}

    class FakeResp:
        status = 200
        def __enter__(self): return self
        def __exit__(self, *args): pass

    def fake_urlopen(req, timeout=5.0):
        captured["url"] = req.full_url
        captured["sig"] = req.headers.get("X-opphub-signature") or req.headers.get("X-OppHub-Signature")
        captured["body"] = req.data
        return FakeResp()

    monkeypatch.setattr(cv_lambda, "CALLBACK_URL", "https://api.opphub.kh/internal/cv-result")
    monkeypatch.setattr(cv_lambda, "CALLBACK_HMAC_SECRET", "super-secret-hmac-key")
    monkeypatch.setattr(cv_lambda.urllib.request, "urlopen", fake_urlopen)

    payload = {"user_id": "42", "upload_id": "u1", "status": "ok", "suggested_skills": ["Python"]}
    cv_lambda._post_callback(payload)

    expected = hmac.new(b"super-secret-hmac-key", captured["body"], hashlib.sha256).hexdigest()
    assert captured["sig"] == f"sha256={expected}"


def test_empty_records_event_handled_cleanly():
    s3 = FakeS3()
    assert cv_lambda.lambda_handler({}, s3_client=s3) == {"processed": 0, "results": []}


def test_corrupt_pdf_still_deletes_incoming_object_and_omits_hmac_when_unset(monkeypatch, caplog):
    caplog.set_level("WARNING")
    bucket = "opphub-cv-uploads-test"
    key = "incoming/42/corrupt.pdf"
    s3 = FakeS3({(bucket, key): b"%PDF-1.4\n%%corrupt-payload-without-xref-secret"})

    sent_headers: dict[str, str] = {}

    def fake_urlopen(req, timeout=5.0):
        sent_headers.update(req.headers)
        raise cv_lambda.urllib.error.URLError("connection refused")

    monkeypatch.setattr(cv_lambda, "CALLBACK_URL", "https://api.opphub.kh/internal/cv-result")
    monkeypatch.setattr(cv_lambda, "CALLBACK_HMAC_SECRET", "")
    monkeypatch.setattr(cv_lambda.urllib.request, "urlopen", fake_urlopen)

    res = cv_lambda.lambda_handler(_event(key, 64, bucket), s3_client=s3)
    assert res["results"][0]["status"] == "rejected"
    assert res["results"][0]["error_reason"] == "parse_error"
    assert (bucket, key) not in s3.objects  # deleted in finally even on parse failure
    assert "X-opphub-signature" not in {k.lower(): v for k, v in sent_headers.items()}
    assert "corrupt-payload-without-xref-secret" not in " ".join(r.getMessage() for r in caplog.records)


@pytest.mark.parametrize("raw_key,stored_key", [
    ("incoming/..%2F99/cv.pdf", "incoming/../99/cv.pdf"),
    ("incoming/42/..%2Fevil.pdf", "incoming/42/../evil.pdf"),
    ("incoming/./42/cv.pdf", "incoming/./42/cv.pdf"),
    ("incoming/42/..\\99\\cv.pdf", "incoming/42/..\\99\\cv.pdf"),
])
def test_s3_key_traversal_segments_are_rejected(raw_key, stored_key):
    bucket = "opphub-cv-uploads-test"
    pdf = text_pdf("Skills: Python, FastAPI")
    s3 = FakeS3({(bucket, stored_key): pdf})

    res = cv_lambda.lambda_handler(_event(raw_key, len(pdf), bucket), s3_client=s3)
    assert res["results"][0]["status"] == "rejected"
    assert res["results"][0]["error_reason"] == "invalid_key"
    assert ".." not in res["results"][0].get("output_key", "")
    assert (bucket, stored_key) not in s3.objects
    assert not any(call[0] == "put_object" for call in s3.calls)
