"""How a resume extraction is turned into scoring inputs."""
from app.schemas.job_extraction import JobExtraction
from app.schemas.resume_extraction import ResumeExtraction
from app.services.candidate_ranking_service import (
    _candidate_skill_pool,
    _candidate_work_text,
    _relevant_experience_months,
)


def _resume() -> ResumeExtraction:
    return ResumeExtraction(
        skills=["Python", "Django"],
        experience=[
            {
                "job_title": "Backend Engineer",
                "company": "PayCo",
                "duration_months": 30,
                "responsibilities": ["Built payment APIs"],
                "technologies": ["python", "PostgreSQL", "AWS"],
            },
            {
                "job_title": "Barista",
                "company": "Cafe",
                "duration_months": 24,
                "responsibilities": ["Made coffee"],
                "technologies": [],
            },
        ],
        projects=[{"name": "Ledger", "description": "Double-entry ledger", "technologies": ["Redis"]}],
    )


def test_skill_pool_includes_technologies_from_roles_and_projects_without_duplicates() -> None:
    assert _candidate_skill_pool(_resume()) == ["Python", "Django", "PostgreSQL", "AWS", "Redis"]


def test_work_text_covers_experience_as_well_as_projects() -> None:
    text = " ".join(_candidate_work_text(_resume()))
    assert "Built payment APIs" in text
    assert "Double-entry ledger" in text


def test_only_relevant_roles_count_toward_experience() -> None:
    job = JobExtraction(required_skills=["Python", "AWS"], domains=["fintech"])
    assert _relevant_experience_months(_resume(), job) == 30
