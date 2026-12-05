from app.domain.scoring.experience import compute_experience_score, is_relevant_role


def test_no_stated_requirement_returns_full_credit() -> None:
    assert compute_experience_score(candidate_experience_months=0, required_experience_years=None) == 1.0
    assert compute_experience_score(candidate_experience_months=0, required_experience_years=0) == 1.0


def test_meeting_requirement_exactly_returns_full_credit() -> None:
    assert compute_experience_score(candidate_experience_months=60, required_experience_years=5) == 1.0


def test_partial_experience_returns_proportional_score() -> None:
    # 24 of 60 required months = 0.4
    assert compute_experience_score(candidate_experience_months=24, required_experience_years=5) == 0.4


def test_exceeding_requirement_does_not_exceed_full_credit() -> None:
    assert compute_experience_score(candidate_experience_months=240, required_experience_years=5) == 1.0


def test_zero_experience_against_stated_requirement_returns_zero() -> None:
    assert compute_experience_score(candidate_experience_months=0, required_experience_years=3) == 0.0


def test_role_using_a_job_skill_is_relevant() -> None:
    assert is_relevant_role(["Python", "Django"], ["Backend Developer"], ["Python", "AWS"], []) is True


def test_role_describing_a_job_skill_is_relevant() -> None:
    assert is_relevant_role([], ["Software Engineer", "Built REST APIs on AWS"], ["AWS"], []) is True


def test_role_in_the_job_domain_is_relevant() -> None:
    assert is_relevant_role([], ["Analyst", "Reconciled card payments"], ["SQL"], ["payments"]) is True


def test_unrelated_role_is_not_relevant() -> None:
    assert (
        is_relevant_role(
            ["Figma", "Photoshop"],
            ["Graphic Designer", "Designed brand identities"],
            ["Python", "PostgreSQL"],
            ["fintech"],
        )
        is False
    )


def test_role_or_job_with_nothing_to_judge_by_counts() -> None:
    assert is_relevant_role([], [""], ["Python"], []) is True
    assert is_relevant_role(["Figma"], ["Designer"], [], []) is True
