"""Skill matching in CV text. Test plan: US-12."""
import pytest

from app.services.cv_skills import BASE_SKILLS, CvError, extract_text, find_skills
from tests.pdf_helpers import blank_pdf, encrypted_pdf, text_pdf


# US-12
def test_find_skills_whole_words_and_aliases():
    found = find_skills("Built apps in JavaScript and C++ with node.js; data in POSTGRES.")
    assert {"JavaScript", "C++", "Node.js", "PostgreSQL"} <= set(found)
    assert "Java" not in found  # "Java" is only part of "JavaScript"
    assert "C" not in found


def test_find_skills_cap_and_order():
    found = find_skills(", ".join(BASE_SKILLS))
    assert len(found) == 40
    assert found == sorted(found, key=str.lower)


def test_find_skills_uses_listing_terms_and_fixes_pdf_quirks():
    # "ﬁ" ligature and a word broken across lines, as pypdf often returns them.
    text = "Certiﬁed in Terra-\nform and Air\nflow"
    found = find_skills(text, extra_terms=["Terraform", "Airflow"])
    assert "Terraform" in found
    assert "Airflow" not in found  # a plain line break inside a word is not joined: no guessing


def test_find_skills_nothing():
    assert find_skills("I like cooking and football.") == []


def test_extract_text_reads_pages():
    text, pages = extract_text(text_pdf("Hello CV reader", "Python and SQL"))
    assert pages == 1 and "Python and SQL" in text


@pytest.mark.parametrize("data, reason", [
    (b"GIF89a not a pdf", "not_pdf"),
    (b"%PDF-1.4\nbroken", "parse_error"),
])
def test_extract_text_rejects_bad_bytes(data, reason):
    with pytest.raises(CvError) as err:
        extract_text(data)
    assert err.value.reason == reason


def test_extract_text_rejects_scans_and_passwords():
    with pytest.raises(CvError) as scanned:
        extract_text(blank_pdf())
    assert scanned.value.reason == "no_text"
    with pytest.raises(CvError) as locked:
        extract_text(encrypted_pdf("Python and SQL skills"))
    assert locked.value.reason == "encrypted"
