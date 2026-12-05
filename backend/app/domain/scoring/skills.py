"""Deterministic skill matching between a candidate and a job.

Not exact-string-only. Each skill goes through three layers before two
skills are compared:

1. Canonicalization: case, whitespace, trailing version numbers
   ("Python 3.11" -> "python") and a table of known aliases
   ("Amazon Web Services" -> "aws", "RESTful APIs" -> "rest api").
2. Variants: a parenthetical names the same thing another way, so
   "Amazon Web Services (AWS)" is matched as both "amazon web services"
   and "aws", and "AWS (EC2, S3)" also as "ec2" and "s3".
3. Core tokens: filler words that carry no technology meaning
   ("strong", "experience", "framework", "apis", "3+ years") are dropped,
   so "Strong proficiency in Python" and "Python" compare equal.

Two skills match when any pair of their variants is canonically equal,
has equal core tokens, or is a near-identical spelling (typo tolerance,
see FUZZY_MATCH_THRESHOLD). Core tokens must be *equal*, not merely
overlapping, which keeps genuinely different technologies apart:
"React" vs "React Native" and "Java" vs "JavaScript" never match.
"""

import re
from dataclasses import dataclass
from difflib import SequenceMatcher

# Required skills matter more than preferred ones for the overall
# skill_score. Named, tunable constants rather than a magic split buried
# in the formula.
REQUIRED_SKILL_WEIGHT = 0.75
PREFERRED_SKILL_WEIGHT = 0.25

# SequenceMatcher.ratio() for genuinely different technologies sits well
# below this bar (e.g. "java" vs "javascript" ~0.57, "react" vs
# "react native" ~0.59, "c" vs "c++" ~0.5), so 0.92 only catches
# near-identical spellings — typos, stray whitespace — not semantically
# different skills.
FUZZY_MATCH_THRESHOLD = 0.92

_ALIASES = {
    "js": "javascript",
    "ts": "typescript",
    "postgres": "postgresql",
    "postgre": "postgresql",
    "postgre sql": "postgresql",
    "react.js": "react",
    "reactjs": "react",
    "node": "node.js",
    "nodejs": "node.js",
    "node js": "node.js",
    "vue.js": "vue",
    "vuejs": "vue",
    "nextjs": "next.js",
    "next js": "next.js",
    "express.js": "express",
    "expressjs": "express",
    "angularjs": "angular",
    "angular.js": "angular",
    "golang": "go",
    "k8s": "kubernetes",
    "amazon web services": "aws",
    "google cloud platform": "gcp",
    "google cloud": "gcp",
    "microsoft azure": "azure",
    "mongo": "mongodb",
    "mongo db": "mongodb",
    "ms sql": "sql server",
    "mssql": "sql server",
    "microsoft sql server": "sql server",
    "c sharp": "c#",
    "dotnet": ".net",
    "dot net": ".net",
    ".net core": ".net",
    "asp.net core": "asp.net",
    "sklearn": "scikit-learn",
    "scikit learn": "scikit-learn",
    "tf": "tensorflow",
    "ml": "machine learning",
    "dl": "deep learning",
    "nlp": "natural language processing",
    "cv": "computer vision",
    "llm": "large language models",
    "llms": "large language models",
    "gen ai": "generative ai",
    "genai": "generative ai",
    "ci cd": "ci/cd",
    "cicd": "ci/cd",
    "ci/cd pipelines": "ci/cd",
    "continuous integration": "ci/cd",
    "continuous integration/continuous deployment": "ci/cd",
    "continuous integration and continuous deployment": "ci/cd",
    "rest": "rest api",
    "restful": "rest api",
    "restful api": "rest api",
    "restful apis": "rest api",
    "rest apis": "rest api",
    "restful services": "rest api",
    "restful web services": "rest api",
    "html5": "html",
    "css3": "css",
    "es6": "javascript",
    "ecmascript": "javascript",
    "py": "python",
    "unix": "linux",
}

# Words that describe *how much* or *what kind* of a skill, not *which*
# skill. Removed before comparing core tokens.
_FILLER_TOKENS = {
    "strong", "solid", "good", "deep", "excellent", "proven", "advanced",
    "basic", "working", "hands-on", "hands", "on", "practical", "professional",
    "experience", "experienced", "knowledge", "understanding", "proficiency",
    "proficient", "familiarity", "familiar", "expertise", "expert", "skills",
    "skill", "ability", "with", "of", "in", "and", "using", "the", "a", "an",
    "framework", "frameworks", "language", "languages", "programming",
    "development", "developer", "library", "libraries", "tool", "tools",
    "platform", "technologies", "technology", "concepts", "fundamentals",
    "basics", "api", "apis", "services", "service", "cloud", "years", "year",
    "yrs", "plus", "least", "at", "microsoft", "ms",
}

_WHITESPACE_RUN = re.compile(r"\s+")
_TRAILING_VERSION = re.compile(r"\s+v?\d+(\.\d+)*\+?$")
_PARENTHETICAL = re.compile(r"\(([^)]*)\)")
_TOKEN = re.compile(r"[a-z0-9][a-z0-9+#./-]*")
_NUMERIC = re.compile(r"^\d+(\.\d+)?\+?$")


def canonical_skill(name: str) -> str:
    """Lowercase, collapse whitespace, drop a trailing version number,
    and resolve known aliases."""
    normalized = _WHITESPACE_RUN.sub(" ", name.strip().lower()).rstrip(".,;:")
    normalized = _TRAILING_VERSION.sub("", normalized) or normalized
    return _ALIASES.get(normalized, normalized)


def _variants(name: str) -> set[str]:
    """The skill itself (without any parenthetical), plus each
    comma-separated item inside a parenthetical, all canonicalized."""
    variants: set[str] = set()
    main = _PARENTHETICAL.sub(" ", name)
    if main.strip():
        variants.add(canonical_skill(main))
    for inner in _PARENTHETICAL.findall(name):
        for part in inner.split(","):
            if part.strip():
                variants.add(canonical_skill(part))
    return {variant for variant in variants if variant}


def _core_tokens(canonical: str) -> frozenset[str]:
    tokens = set()
    for token in _TOKEN.findall(canonical):
        token = token.rstrip(".")
        if not token or token in _FILLER_TOKENS or _NUMERIC.match(token):
            continue
        tokens.add(_ALIASES.get(token, token))
    return frozenset(tokens)


def _variants_match(a: str, b: str) -> bool:
    if a == b:
        return True
    core_a, core_b = _core_tokens(a), _core_tokens(b)
    if core_a and core_a == core_b:
        return True
    return SequenceMatcher(None, a, b).ratio() >= FUZZY_MATCH_THRESHOLD


def skills_match(a: str, b: str) -> bool:
    variants_a, variants_b = _variants(a), _variants(b)
    if not variants_a or not variants_b:
        return False
    return any(_variants_match(va, vb) for va in variants_a for vb in variants_b)


def _find_match(target: str, pool: list[str]) -> str | None:
    for candidate_skill in pool:
        if skills_match(target, candidate_skill):
            return candidate_skill
    return None


@dataclass(frozen=True)
class SkillMatchResult:
    score: float
    matched_required: list[str]
    missing_required: list[str]
    matched_preferred: list[str]


def match_skills(
    candidate_skills: list[str], required_skills: list[str], preferred_skills: list[str]
) -> SkillMatchResult:
    """Score is required_ratio * 0.75 + preferred_ratio * 0.25.

    A job that lists no skills in a category can't be failed on that
    category — an empty required_skills or preferred_skills list scores
    that category as fully satisfied rather than penalizing or silently
    dropping it from the weighted formula.
    """
    matched_required: list[str] = []
    missing_required: list[str] = []
    for skill in required_skills:
        if _find_match(skill, candidate_skills) is not None:
            matched_required.append(skill)
        else:
            missing_required.append(skill)

    matched_preferred = [
        skill for skill in preferred_skills if _find_match(skill, candidate_skills) is not None
    ]

    required_ratio = len(matched_required) / len(required_skills) if required_skills else 1.0
    preferred_ratio = (
        len(matched_preferred) / len(preferred_skills) if preferred_skills else 1.0
    )
    score = required_ratio * REQUIRED_SKILL_WEIGHT + preferred_ratio * PREFERRED_SKILL_WEIGHT

    return SkillMatchResult(
        score=score,
        matched_required=matched_required,
        missing_required=missing_required,
        matched_preferred=matched_preferred,
    )


def mentions_skill(skill: str, text: str) -> bool:
    """True when every core token of some variant of `skill` appears as
    a word in free text, e.g. "REST APIs" in "Built REST APIs in Django".
    Used to judge whether a role's description involves a skill."""
    words = {_ALIASES.get(token.rstrip("."), token.rstrip(".")) for token in _TOKEN.findall(text.lower())}
    for variant in _variants(skill):
        core = _core_tokens(variant)
        if core and core <= words:
            return True
    return False
