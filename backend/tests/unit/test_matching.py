from datetime import datetime

import pytest

from app.models.opportunity import Opportunity, OpportunityCategory
from app.models.user import User, UserRole
from app.services.matching import (
    BACHELOR, DOCTORATE, HIGH_SCHOOL, MASTER, UNDERGRAD,
    can_score, education_levels, score_opportunity, user_level,
)


def student(**kw):
    base = dict(role=UserRole.STUDENT, skills="Python, React, SQL",
                field_of_study="Computer Science & Engineering", education_level="Bachelor Year 4",
                email_verified_at=datetime(2026, 1, 1))
    base.update(kw)
    return User(**base)


def listing(**kw):
    base = dict(category=OpportunityCategory.INTERNSHIP, skills="Python, React, SQL",
                field_of_study="Computer Science", education_level="Undergraduate (Year 3 or 4)")
    base.update(kw)
    return Opportunity(**base)


# --- who gets a score ---
@pytest.mark.parametrize("user,expected", [
    (None, False),
    (student(), True),
    (student(role=UserRole.PUBLIC), True),
    (student(email_verified_at=None), False),  # unverified email: browse only, no score
    (student(role=UserRole.TEACHER), False),
    (student(role=UserRole.STAFF), False),
    (student(skills=None, field_of_study=None, education_level=None), False),  # empty profile
    (student(skills=None, field_of_study=None), True),  # education alone is enough to compare
])
def test_can_score(user, expected):
    assert can_score(user) is expected


# --- skills ---
def test_perfect_match_is_100():
    r = score_opportunity(student(), listing())
    assert r.score == 100
    assert r.matched_skills == ["Python", "React", "SQL"] and r.missing_skills == []


def test_skills_are_case_insensitive_and_trimmed():
    r = score_opportunity(student(skills=" python ,REACT"), listing(skills="Python, React"))
    assert r.matched_skills == ["Python", "React"]


def test_related_skill_gives_half_credit():
    r = score_opportunity(student(skills="SQL"), listing(skills="PostgreSQL", field_of_study=None, education_level=None))
    assert r.score == 50
    assert r.related_skills == ["PostgreSQL (SQL)"]


def test_missing_skills_are_listed():
    r = score_opportunity(student(skills="Python"), listing(skills="Python, Go, Rust", field_of_study=None, education_level=None))
    assert r.score == 33 and r.missing_skills == ["Go", "Rust"]


def test_no_skills_on_profile_scores_zero_for_skills_and_says_why():
    r = score_opportunity(student(skills=None), listing())
    assert r.score == 40  # field 25 + education 15 of 100
    assert any("Add your skills" in t for t in r.tips)


# --- field of study ---
@pytest.mark.parametrize("mine,theirs,expected", [
    ("Computer Science & Engineering", "Computer Science", "strong"),
    ("Computer Science & Engineering", "All Fields (STEM, Policy)", "strong"),
    ("Computer Science & Engineering", "Information Technology", "related"),
    ("Computer Science & Engineering", "Software Engineering", "related"),  # shares only a generic word
    ("Computer Science & Engineering", "Environmental Science, Public Health", "none"),
    ("Computer Science & Engineering", "Media & Communications", "none"),
])
def test_field_match(mine, theirs, expected):
    r = score_opportunity(student(field_of_study=mine), listing(field_of_study=theirs))
    assert r.field_match == expected


# --- education ---
@pytest.mark.parametrize("text,levels", [
    ("Undergraduate (Year 3 or 4)", {UNDERGRAD}),
    ("Bachelor's Student", {UNDERGRAD}),
    ("Bachelor's Degree", {BACHELOR}),
    ("Bachelor or equivalent", {BACHELOR}),
    ("Vocational or Bachelor", {HIGH_SCHOOL, BACHELOR}),
    ("High School or University Student", {HIGH_SCHOOL, UNDERGRAD}),
    ("Postgraduate / Master's Degree", {MASTER}),
    ("Master's / PhD", {MASTER, DOCTORATE}),
    ("Open to All Students & Professionals", None),
    ("", None),
    (None, None),
])
def test_education_levels(text, levels):
    assert education_levels(text) == levels


def test_user_level():
    assert user_level("Bachelor Year 4") == UNDERGRAD
    assert user_level("Doctorate") == DOCTORATE
    assert user_level("something else") is None


def test_final_year_student_is_close_to_a_bachelors_job():
    r = score_opportunity(student(), listing(category=OpportunityCategory.JOB, education_level="Bachelor's Degree"))
    assert r.education_match == "close"
    assert any("final-year" in t for t in r.tips)


def test_more_qualified_than_a_job_asks_still_meets():
    r = score_opportunity(student(education_level="Master's"),
                          listing(category=OpportunityCategory.JOB, education_level="Bachelor's Degree"))
    assert r.education_match == "meets"


def test_scholarship_level_is_the_degree_you_will_study():
    # A master's scholarship needs a bachelor's degree, not a master's.
    graduate = student(education_level="Bachelor's Degree")
    r = score_opportunity(graduate, listing(category=OpportunityCategory.SCHOLARSHIP, education_level="Master's Degree"))
    assert r.education_match == "meets"


def test_open_to_all_is_not_compared():
    r = score_opportunity(student(), listing(education_level="Open to All Students"))
    assert r.education_match is None and r.score == 100


def test_listing_with_no_information_scores_zero_without_crashing():
    r = score_opportunity(student(), listing(skills=None, field_of_study=None, education_level=None))
    assert r.score == 0
