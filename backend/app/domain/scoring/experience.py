"""Deterministic experience-duration scoring.

candidate_experience_months is expected to already be computed
deterministically (see app.services.duration) and to count only roles
that are relevant to the job (see is_relevant_role) — this module only
does the comparison against the job's stated requirement.
"""

from app.domain.scoring.project import focus_terms
from app.domain.scoring.skills import mentions_skill, skills_match


def compute_experience_score(
    candidate_experience_months: int, required_experience_years: float | None
) -> float:
    """A saturating ratio: meeting or exceeding the requirement is full
    credit, exceeding it further adds nothing more. A job that states no
    experience requirement can't be failed on one."""
    if required_experience_years is None or required_experience_years <= 0:
        return 1.0

    required_months = required_experience_years * 12
    ratio = candidate_experience_months / required_months
    return min(max(ratio, 0.0), 1.0)


def is_relevant_role(
    role_technologies: list[str],
    role_texts: list[str],
    job_skills: list[str],
    job_focus: list[str],
) -> bool:
    """Whether a past role counts toward a job's experience requirement.

    Four years as a graphic designer shouldn't satisfy "3+ years" for a
    backend role. A role counts when it used one of the job's skills
    (listed as a technology or named in its description) or its work
    touches the job's domains/keywords. When there's nothing to judge by
    (a job with no skills or focus, or a role with no detail at all) the
    role counts, rather than penalizing a sparse resume or posting.
    """
    role_text = " ".join(text for text in role_texts if text)
    if not job_skills and not job_focus:
        return True
    if not role_technologies and not role_text.strip():
        return True

    for skill in job_skills:
        if any(skills_match(skill, technology) for technology in role_technologies):
            return True
        if mentions_skill(skill, role_text):
            return True

    return bool(focus_terms(job_focus) & focus_terms([role_text, *role_technologies]))
