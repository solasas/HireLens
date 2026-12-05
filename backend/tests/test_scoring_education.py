from app.domain.scoring.education import compute_education_score


def test_no_detectable_requirement_returns_full_credit() -> None:
    assert compute_education_score(candidate_education=[], education_requirements=[]) == 1.0
    assert (
        compute_education_score(
            candidate_education=[], education_requirements=["Strong communication skills"]
        )
        == 1.0
    )


def test_candidate_meets_required_degree_level() -> None:
    score = compute_education_score(
        candidate_education=["B.S. in Computer Science"],
        education_requirements=["Bachelor's degree in Computer Science or related field"],
    )
    assert score == 1.0


def test_candidate_exceeds_required_degree_level() -> None:
    score = compute_education_score(
        candidate_education=["M.S. in Computer Science"],
        education_requirements=["Bachelor's degree required"],
    )
    assert score == 1.0


def test_candidate_one_level_below_requirement_gets_partial_credit() -> None:
    score = compute_education_score(
        candidate_education=["Associate degree"],
        education_requirements=["Bachelor's degree required"],
    )
    assert score == 0.5


def test_candidate_more_than_one_level_below_requirement_gets_zero() -> None:
    score = compute_education_score(
        candidate_education=["High school diploma"],
        education_requirements=["Master's degree required"],
    )
    assert score == 0.0


def test_no_candidate_education_against_stated_requirement_returns_zero() -> None:
    score = compute_education_score(
        candidate_education=[], education_requirements=["Bachelor's degree required"]
    )
    assert score == 0.0


def test_engineering_and_applications_degrees_are_recognized() -> None:
    requirement = ["Bachelor's degree in Computer Science or a related field"]
    for degree in ["B.Tech Computer Science", "B.E. Information Technology", "BCA", "BSc Physics", "B.S. Mathematics"]:
        assert compute_education_score([degree], requirement) == 1.0, degree
    for degree in ["M.Tech Software Engineering", "MCA", "M.S. Computer Science", "MBA"]:
        assert compute_education_score([degree], ["Master's degree required"]) == 1.0, degree


def test_ordinary_words_in_a_requirement_are_not_read_as_degrees() -> None:
    # "must be" contains "be" (Bachelor of Engineering) — requirement stays high school.
    score = compute_education_score(
        candidate_education=["High School Diploma"],
        education_requirements=["High school diploma; candidates must be fluent in English"],
    )
    assert score == 1.0


def test_unclassifiable_candidate_degree_gets_partial_credit_not_zero() -> None:
    score = compute_education_score(
        candidate_education=["Certificate in Something Unusual"],
        education_requirements=["Bachelor's degree"],
    )
    assert score == 0.5


def test_equivalent_experience_clause_softens_a_large_gap() -> None:
    score = compute_education_score(
        candidate_education=["High School"],
        education_requirements=["Bachelor's degree or equivalent practical experience"],
    )
    assert score == 0.5
