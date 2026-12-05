"""Deterministic education-level scoring.

Compares the highest degree level detectable in the candidate's
education entries against the highest degree level explicitly mentioned
across the job's education requirements. A keyword-based ordinal
comparison, not free-text semantic matching — deterministic and
auditable.

Degree names vary a lot by country ("B.Tech", "B.E.", "BCA", "M.Tech",
"MCA" are as common as "Bachelor of Science"), so dots and apostrophes
are stripped and whole words are matched. Very short abbreviations that
are also ordinary English words ("BE", "ME", "BA", "MA", "BS", "MS")
are only trusted on the candidate's degree field, never on a job's
requirement sentence, where "must be" would otherwise read as a degree.

Benefit of the doubt in both directions: a requirement whose level
can't be detected is full credit, and a candidate who lists a degree we
can't classify gets partial credit rather than zero.
"""

import re

_DEGREE_PATTERNS: list[tuple[int, tuple[str, ...]]] = [
    (4, ("phd", "ph d", "doctorate", "doctoral", "dphil", "doctor of")),
    (
        3,
        (
            "master", "masters", "msc", "m sc", "mtech", "m tech", "meng", "m eng",
            "mba", "mca", "mcom", "m com", "mphil", "m phil", "mfa", "mpharm",
            "postgraduate", "post graduate",
        ),
    ),
    (
        2,
        (
            "bachelor", "bachelors", "bsc", "b sc", "btech", "b tech", "beng", "b eng",
            "bca", "bcom", "b com", "bba", "bfa", "barch", "b arch", "bpharm",
            "undergraduate", "college degree", "university degree",
        ),
    ),
    (1, ("associate", "diploma", "foundation degree", "hnd")),
    (0, ("high school", "secondary school", "higher secondary", "12th", "hsc", "ged")),
]

# Only trusted when reading the candidate's own degree field.
_AMBIGUOUS_ABBREVIATIONS: list[tuple[int, tuple[str, ...]]] = [
    (3, ("ms", "ma", "me", "m s", "m a", "m e")),
    (2, ("bs", "ba", "be", "b s", "b a", "b e")),
]

_EQUIVALENT_PHRASES = ("equivalent", "or related experience", "or relevant experience")

PARTIAL_CREDIT_SCORE = 0.5


def _normalize(text: str) -> str:
    lowered = text.lower().replace("’", "'").replace("'s", "s").replace("'", "")
    lowered = re.sub(r"[.\-/()]", " ", lowered)
    return " " + re.sub(r"\s+", " ", lowered).strip() + " "


def _contains_word(haystack: str, phrase: str) -> bool:
    return f" {phrase} " in haystack


def _detect_level(text: str, *, allow_ambiguous: bool) -> int | None:
    normalized = _normalize(text)
    for level, keywords in _DEGREE_PATTERNS:
        if any(_contains_word(normalized, keyword) for keyword in keywords):
            return level
    if allow_ambiguous:
        for level, keywords in _AMBIGUOUS_ABBREVIATIONS:
            if any(_contains_word(normalized, keyword) for keyword in keywords):
                return level
    return None


def _highest_level(texts: list[str], *, allow_ambiguous: bool) -> int | None:
    levels = [
        level
        for text in texts
        if (level := _detect_level(text, allow_ambiguous=allow_ambiguous)) is not None
    ]
    return max(levels) if levels else None


def compute_education_score(
    candidate_education: list[str], education_requirements: list[str]
) -> float:
    required_level = _highest_level(education_requirements, allow_ambiguous=False)
    if required_level is None:
        return 1.0

    candidate_texts = [text for text in candidate_education if text and text.strip()]
    if not candidate_texts:
        return 0.0

    candidate_level = _highest_level(candidate_texts, allow_ambiguous=True)
    if candidate_level is None:
        # They list a qualification we can't classify: don't treat it as none.
        return PARTIAL_CREDIT_SCORE

    gap = required_level - candidate_level
    if gap <= 0:
        return 1.0

    accepts_equivalent = any(
        phrase in requirement.lower()
        for requirement in education_requirements
        for phrase in _EQUIVALENT_PHRASES
    )
    if gap == 1 or accepts_equivalent:
        return PARTIAL_CREDIT_SCORE
    return 0.0
