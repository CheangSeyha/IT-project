"""Unit tests for the opphub-cv-skill-extractor Lambda function."""
from __future__ import annotations

import importlib.util
import io
import json
import sys
from pathlib import Path
from types import SimpleNamespace

LAMBDA_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = Path(__file__).resolve().parents[3] / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from tests.pdf_helpers import blank_pdf, encrypted_pdf, text_pdf  # noqa: E402

spec = importlib.util.spec_from_file_location("cv_lambda", LAMBDA_DIR / "lambda_function.py")
assert spec and spec.loader
cv_lambda = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cv_lambda)


class FakeS3:
    """In-memory S3 mock storing bucket objects and recording API calls."""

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


def _s3_event(key: str, size: int = 1024, bucket: str = "opphub-cv-uploads-test") -> dict:
    return {
        "Records": [
            {
                "eventName": "ObjectCreated:Put",
                "s3": {
                    "bucket": {"name": bucket},
                    "object": {"key": key, "size": size},
                },
            }
        ]
    }


def test_t1_valid_cv_extracts_skills_and_deletes_pdf():
    bucket = "opphub-cv-uploads-test"
    key = "incoming/42/cv-20261219.pdf"
    pdf_bytes = text_pdf(
        "Cheang Student - Software Engineering CV",
        "Skills: Python, postgres, React.js, Docker, AWS",
    )
    s3 = FakeS3({(bucket, key): pdf_bytes})
    ctx = SimpleNamespace(aws_request_id="req-t1")

    res = cv_lambda.lambda_handler(_s3_event(key, len(pdf_bytes), bucket), ctx, s3_client=s3)

    assert res["processed"] == 1
    assert res["results"][0]["status"] == "ok"
    assert (bucket, key) not in s3.objects  # raw PDF deleted
    out = json.loads(s3.objects[(bucket, "processed/42/cv-20261219.json")].decode("utf-8"))
    assert out["status"] == "ok"
    assert out["suggested_skills"] == ["AWS", "Docker", "PostgreSQL", "Python", "React"]
    assert out["request_id"] == "req-t1"


def test_t2_word_boundary_guard():
    bucket = "opphub-cv-uploads-test"
    key = "incoming/42/boundary.pdf"
    pdf_bytes = text_pdf("I love JavaScript and plan to go to school in IT department.")
    s3 = FakeS3({(bucket, key): pdf_bytes})

    cv_lambda.lambda_handler(_s3_event(key, len(pdf_bytes), bucket), s3_client=s3)
    out = json.loads(s3.objects[(bucket, "processed/42/boundary.json")].decode("utf-8"))
    assert out["suggested_skills"] == ["JavaScript"]


def test_t3_non_pdf_rejected_and_deleted():
    bucket = "opphub-cv-uploads-test"
    key = "incoming/99/bad.pdf"
    s3 = FakeS3({(bucket, key): b"plain text pretending to be a PDF"})

    res = cv_lambda.lambda_handler(_s3_event(key, 33, bucket), s3_client=s3)
    assert res["results"][0]["error_reason"] == "not_pdf"
    assert (bucket, key) not in s3.objects
    out = json.loads(s3.objects[(bucket, "processed/99/bad.json")].decode("utf-8"))
    assert out["status"] == "rejected"
    assert out["error_reason"] == "not_pdf"


def test_t4_oversized_rejected_before_get_object():
    bucket = "opphub-cv-uploads-test"
    key = "incoming/99/huge.pdf"
    s3 = FakeS3({(bucket, key): b"%PDF-1.4 fake"})

    res = cv_lambda.lambda_handler(_s3_event(key, 5_000_001, bucket), s3_client=s3)
    assert res["results"][0]["error_reason"] == "too_large"
    assert not any(c[0] == "get_object" for c in s3.calls)
    assert (bucket, key) not in s3.objects


def test_t5_anti_recursion_guard_skips_processed_key():
    s3 = FakeS3()
    res = cv_lambda.lambda_handler(_s3_event("processed/42/cv-20261219.json"), s3_client=s3)
    assert res["results"][0]["status"] == "skipped"
    assert s3.calls == []


def test_t6_flat_url_encoded_learner_lab_key():
    bucket = "opphub-cv-uploads-test"
    decoded_key = "incoming/sample cv.pdf"
    pdf_bytes = text_pdf("Experience with FastAPI, Kubernetes, and Terraform.")
    s3 = FakeS3({(bucket, decoded_key): pdf_bytes})

    res = cv_lambda.lambda_handler(_s3_event("incoming/sample+cv.pdf", len(pdf_bytes), bucket), s3_client=s3)
    assert res["results"][0]["user_id"] == "unknown"
    assert res["results"][0]["output_key"] == "processed/unknown/sample cv.json"
    out = json.loads(s3.objects[(bucket, "processed/unknown/sample cv.json")].decode("utf-8"))
    assert out["suggested_skills"] == ["FastAPI", "Kubernetes", "Terraform"]


def test_scanned_and_encrypted_pdfs_rejected_and_deleted():
    bucket = "opphub-cv-uploads-test"
    s3 = FakeS3({
        (bucket, "incoming/7/scan.pdf"): blank_pdf(),
        (bucket, "incoming/8/locked.pdf"): encrypted_pdf("Python SQL"),
    })
    res1 = cv_lambda.lambda_handler(_s3_event("incoming/7/scan.pdf", 500, bucket), s3_client=s3)
    res2 = cv_lambda.lambda_handler(_s3_event("incoming/8/locked.pdf", 500, bucket), s3_client=s3)
    assert res1["results"][0]["error_reason"] == "no_text"
    assert res2["results"][0]["error_reason"] == "encrypted"
    assert (bucket, "incoming/7/scan.pdf") not in s3.objects
    assert (bucket, "incoming/8/locked.pdf") not in s3.objects
