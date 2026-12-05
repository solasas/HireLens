"""Deterministic project/domain relevance scoring.

A keyword-overlap heuristic between what the candidate has actually
worked on (projects *and* work experience: descriptions, responsibilities,
technologies) and the job's focus. Deliberately not embedding-based —
unlike semantic_score — and named accordingly so it's never mistaken for
true semantic similarity.

The job's focus is its domains and keywords. Responsibilities are long,
generic sentences ("collaborate with the team…"), so they are only used
when a job lists no domains or keywords at all. Words are lightly
stemmed ("payments" == "payment", "microservices" == "microservice").

Coverage saturates: a candidate who covers a solid share of the job's
focus terms gets full credit, because no real resume repeats every
keyword in a posting.
"""

import re

_WORD = re.compile(r"[a-z0-9][a-z0-9+#-]*")
_STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with",
    "is", "are", "our", "we", "you", "your", "will", "be", "as", "that",
    "this", "at", "by", "from", "using", "it", "its", "into", "across",
    "within", "new", "work", "team", "teams", "build", "building", "help",
    "ensure", "use", "across", "other", "such", "etc", "including",
}

# Share of the job's focus terms that earns full credit.
FOCUS_SATURATION = 0.6
# Responsibilities are a much bigger, noisier vocabulary.
RESPONSIBILITY_SATURATION = 0.35


def _stem(word: str) -> str:
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 5 and word.endswith("ing"):
        return word[:-3]
    if len(word) > 4 and word.endswith("ed"):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _tokenize(text: str) -> set[str]:
    return {
        _stem(word)
        for word in _WORD.findall(text.lower())
        if word not in _STOPWORDS and len(word) > 1
    }


def _tokens(texts: list[str]) -> set[str]:
    tokens: set[str] = set()
    for text in texts:
        tokens |= _tokenize(text)
    return tokens


def focus_terms(texts: list[str]) -> set[str]:
    """Stemmed vocabulary of some texts, as used for overlap scoring."""
    return _tokens(texts)


def compute_project_score(
    candidate_project_text: list[str],
    job_domains: list[str],
    job_keywords: list[str],
    job_responsibilities: list[str],
) -> float:
    """Saturating overlap: the share of the job's focus vocabulary that
    the candidate's work covers, scaled so FOCUS_SATURATION coverage is
    full credit. A job with no domain/keyword/responsibility signal at
    all can't be failed on this."""
    job_tokens = _tokens([*job_domains, *job_keywords])
    saturation = FOCUS_SATURATION
    if not job_tokens:
        job_tokens = _tokens(job_responsibilities)
        saturation = RESPONSIBILITY_SATURATION
    if not job_tokens:
        return 1.0

    candidate_tokens = _tokens(candidate_project_text)
    if not candidate_tokens:
        return 0.0

    coverage = len(job_tokens & candidate_tokens) / len(job_tokens)
    return min(1.0, coverage / saturation)
