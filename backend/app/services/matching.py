"""Profile match score: how well a listing fits a student's skills, field and education.

A plain weighted rule so the result can be explained to the student:

    skills 60%  +  field of study 25%  +  education level 15%

A part is left out (and the other weights scaled up) when the listing gives no
information for it, so a listing with no education requirement isn't penalised.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional

from app.models.opportunity import Opportunity, OpportunityCategory
from app.models.user import User, UserRole

WEIGHTS = {"skills": 0.60, "field": 0.25, "education": 0.15}
HIGH_MATCH_THRESHOLD = 60  # the "High profile match" filter

# Only people who apply get a score.
SCORED_ROLES = {UserRole.STUDENT, UserRole.PUBLIC}

# --- Skills ------------------------------------------------------------------
# Close relatives earn half credit. Keep this small and obvious.
RELATED_SKILLS = [
    {"sql", "postgresql", "mysql", "sqlite", "bigquery", "database"},
    {"javascript", "typescript", "react", "next.js", "node.js"},
    {"python", "fastapi", "django", "flask"},
    {"machine learning", "pytorch", "tensorflow", "nlp", "deep learning"},
    {"linux", "network security", "networking"},
    {"git", "github"},
]


def _skills(raw: Optional[str]) -> list[str]:
    return [s.strip() for s in (raw or "").split(",") if s.strip()]


def _related(a: str, b: str) -> bool:
    return any(a in group and b in group for group in RELATED_SKILLS)


# --- Field of study ----------------------------------------------------------
STOPWORDS = {"and", "or", "of", "the", "for", "&", "all", "fields", "studies", "program"}
# Too broad on their own: "Environmental Science" is not a strong match for "Computer Science".
GENERIC_WORDS = {"science", "sciences", "engineering", "technology", "management", "education"}
TECH_WORDS = {
    "computer", "software", "information", "technology", "it", "data", "cybersecurity",
    "networking", "artificial", "intelligence", "ai", "engineering",
}


def _words(text: Optional[str]) -> set[str]:
    return {w for w in re.findall(r"[a-z]+", (text or "").lower()) if w not in STOPWORDS}


# --- Education ---------------------------------------------------------------
HIGH_SCHOOL, UNDERGRAD, BACHELOR, MASTER, DOCTORATE = 1, 2, 3, 4, 5
LEVEL_NAMES = {
    HIGH_SCHOOL: "high school / vocational",
    UNDERGRAD: "undergraduate student",
    BACHELOR: "bachelor's degree",
    MASTER: "master's degree",
    DOCTORATE: "doctorate",
}
OPEN_TO_ALL = ("open to all", "any level", "all levels", "anyone")


def education_levels(text: Optional[str]) -> Optional[set[int]]:
    """Levels a free-text education field mentions. None = no requirement / unknown."""
    t = (text or "").lower()
    if not t.strip() or any(p in t for p in OPEN_TO_ALL):
        return None
    levels: set[int] = set()
    if "high school" in t or "vocational" in t:
        levels.add(HIGH_SCHOOL)
    if "undergraduate" in t or "year" in t or "university student" in t or (
        "bachelor" in t and "student" in t
    ):
        levels.add(UNDERGRAD)
    elif "bachelor" in t:
        levels.add(BACHELOR)
    if "master" in t or "postgraduate" in t:
        levels.add(MASTER)
    if "phd" in t or "doctor" in t:
        levels.add(DOCTORATE)
    return levels or None


def user_level(text: Optional[str]) -> Optional[int]:
    levels = education_levels(text)
    return max(levels) if levels else None


# --- Result ------------------------------------------------------------------
@dataclass
class MatchResult:
    score: int
    matched_skills: list[str] = field(default_factory=list)
    related_skills: list[str] = field(default_factory=list)  # listing skill (your skill)
    missing_skills: list[str] = field(default_factory=list)
    field_match: Optional[str] = None  # "strong" | "related" | "none" | None (not compared)
    education_match: Optional[str] = None  # "meets" | "close" | "no" | None (not compared)
    tips: list[str] = field(default_factory=list)

    def details(self) -> dict:
        return {
            "matched_skills": self.matched_skills,
            "related_skills": self.related_skills,
            "missing_skills": self.missing_skills,
            "field_match": self.field_match,
            "education_match": self.education_match,
            "tips": self.tips,
        }


def can_score(user: Optional[User]) -> bool:
    """Scores need a signed-in, email-verified applicant with at least some profile to compare."""
    return bool(
        user
        and user.role in SCORED_ROLES
        and user.email_verified_at is not None
        and (_skills(user.skills) or user.field_of_study or user.education_level)
    )


def score_opportunity(user: User, opp: Opportunity) -> MatchResult:
    parts: dict[str, float] = {}
    result = MatchResult(score=0)

    # Skills: share of the listing's skills the student has.
    opp_skills = _skills(opp.skills)
    mine = {s.lower(): s for s in _skills(user.skills)}
    if opp_skills:
        credit = 0.0
        for skill in opp_skills:
            key = skill.lower()
            if key in mine:
                credit += 1
                result.matched_skills.append(skill)
            else:
                near = next((m for m in mine if _related(key, m)), None)
                if near:
                    credit += 0.5
                    result.related_skills.append(f"{skill} ({mine[near]})")
                else:
                    result.missing_skills.append(skill)
        parts["skills"] = credit / len(opp_skills)
        if not mine:
            result.tips.append("Add your skills to your profile to get an accurate match.")

    # Field of study: shared words, or both in tech.
    opp_words, my_words = _words(opp.field_of_study), _words(user.field_of_study)
    if opp.field_of_study and "all fields" in opp.field_of_study.lower():
        parts["field"], result.field_match = 1.0, "strong"
    elif opp_words and my_words:
        if (opp_words & my_words) - GENERIC_WORDS:
            parts["field"], result.field_match = 1.0, "strong"
        elif opp_words & TECH_WORDS and my_words & TECH_WORDS:
            parts["field"], result.field_match = 0.6, "related"
        else:
            parts["field"], result.field_match = 0.0, "none"
    elif opp_words:
        parts["field"] = 0.0
        result.tips.append("Add your field of study to your profile.")

    # Education: scholarships name the degree you'll study, so you need the level below it.
    needed = education_levels(opp.education_level)
    mine_level = user_level(user.education_level)
    if needed:
        if opp.category == OpportunityCategory.SCHOLARSHIP:
            needed = {max(HIGH_SCHOOL, lvl - 1) for lvl in needed}
        if mine_level is None:
            parts["education"] = 0.0
            result.tips.append("Add your education level to your profile.")
        elif mine_level in needed or (opp.category == OpportunityCategory.JOB and mine_level > max(needed)):
            parts["education"], result.education_match = 1.0, "meets"
        elif min(abs(mine_level - lvl) for lvl in needed) == 1:
            parts["education"], result.education_match = 0.5, "close"
            if mine_level < min(needed):
                result.tips.append(f"Usually needs a {LEVEL_NAMES[min(needed)]}; check if final-year students can apply.")
        else:
            parts["education"], result.education_match = 0.0, "no"

    if parts:
        total_weight = sum(WEIGHTS[k] for k in parts)
        result.score = round(100 * sum(WEIGHTS[k] * v for k, v in parts.items()) / total_weight)
    return result
