"""Evaluates a batch of resumes against one job and persists each result.

Orchestrates everything already built — PDF parsing, resume extraction,
the deterministic matching engine, semantic similarity, and LLM
evaluation reasoning — then writes one Evaluation row per candidate.
Embeds the job text exactly once and batches every candidate's
embedding into a single call, rather than re-embedding the job text
once per candidate (see _embed_job_and_candidates below).
"""

import logging
import uuid
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.domain.scoring import CandidateProfile, JobProfile, score_candidate
from app.domain.scoring.experience import is_relevant_role
from app.models.job_description import JobDescription
from app.repositories.candidate_repository import get_or_create_candidate
from app.repositories.evaluation_repository import create_evaluation
from app.repositories.resume_repository import create_resume
from app.schemas.job_extraction import JobExtraction
from app.schemas.resume_extraction import ResumeExtraction
from app.services.embedding_service import embed_documents, embed_text
from app.services.embeddings.base import EmbeddingProvider
from app.services.evaluation_service import evaluate_candidate
from app.services.llm.base import LLMProvider
from app.services.llm.prompts.resume_extraction import RESUME_EXTRACTION_PROMPT_VERSION
from app.services.pdf_parser import parse_resume_pdf
from app.services.resume_extraction_service import extract_resume

logger = logging.getLogger(__name__)

# match-v2: skills include technologies listed under jobs and projects;
# project relevance reads work experience too; experience counts only
# roles relevant to the job; broader degree, skill-alias
# and date recognition. Stored on every evaluation for auditability.
SCORING_VERSION = "match-v2"


@dataclass
class _ParsedCandidate:
    filename: str
    raw_text: str
    extraction: ResumeExtraction


def _job_extraction_view(job: JobDescription) -> JobExtraction:
    """job.structured_data is exactly extraction.model_dump() from when
    the job was created, so this is just re-hydrating it — no field
    mapping to keep in sync."""
    return JobExtraction.model_validate(job.structured_data)


def _job_semantic_text(job_extraction: JobExtraction) -> str:
    return "\n".join(
        [
            *job_extraction.required_skills,
            *job_extraction.preferred_skills,
            *job_extraction.responsibilities,
        ]
    )


def _candidate_semantic_text(extraction: ResumeExtraction) -> str:
    experience_text = [
        responsibility for entry in extraction.experience for responsibility in entry.responsibilities
    ]
    project_text = [
        f"{project.name or ''}: {project.description or ''}".strip() for project in extraction.projects
    ]
    return "\n".join([*extraction.skills, *project_text, *experience_text])


def _candidate_skill_pool(extraction: ResumeExtraction) -> list[str]:
    """Skills section plus every technology named under a job or a
    project, de-duplicated case-insensitively in first-seen order. Plenty
    of strong resumes list their stack per role rather than (or as well
    as) in a skills section."""
    pool: list[str] = []
    seen: set[str] = set()
    sources = [
        extraction.skills,
        *(entry.technologies for entry in extraction.experience),
        *(project.technologies for project in extraction.projects),
    ]
    for source in sources:
        for skill in source:
            key = skill.strip().lower()
            if key and key not in seen:
                seen.add(key)
                pool.append(skill)
    return pool


def _candidate_work_text(extraction: ResumeExtraction) -> list[str]:
    """What the candidate has actually worked on, for project/domain
    relevance: projects and work experience alike."""
    texts: list[str] = []
    if extraction.summary:
        texts.append(extraction.summary)
    for project in extraction.projects:
        texts.append(f"{project.name or ''}: {project.description or ''}".strip(": "))
        texts.extend(project.responsibilities)
        texts.extend(project.technologies)
    for entry in extraction.experience:
        texts.append(f"{entry.job_title or ''} {entry.company or ''}".strip())
        texts.extend(entry.responsibilities)
        texts.extend(entry.technologies)
    return [text for text in texts if text]


def _relevant_experience_months(
    extraction: ResumeExtraction, job_extraction: JobExtraction
) -> int:
    """Months across roles that are relevant to this job (see
    is_relevant_role). Unrelated jobs don't count toward its
    experience requirement."""
    job_skills = [*job_extraction.required_skills, *job_extraction.preferred_skills]
    job_focus = [*job_extraction.domains, *job_extraction.keywords]
    return sum(
        entry.duration_months or 0
        for entry in extraction.experience
        if is_relevant_role(
            entry.technologies,
            [entry.job_title or "", *entry.responsibilities],
            job_skills,
            job_focus,
        )
    )


async def _embed_job_and_candidates(
    job_extraction: JobExtraction,
    candidates: list[_ParsedCandidate],
    *,
    embedding_provider: EmbeddingProvider,
) -> tuple[list[float], list[list[float]]]:
    """One call for the job's embedding, one batched call for every
    candidate's embedding — never one call per candidate."""
    job_vector = await embed_text(_job_semantic_text(job_extraction), provider=embedding_provider)
    candidate_texts = [_candidate_semantic_text(c.extraction) for c in candidates]
    candidate_vectors = await embed_documents(candidate_texts, provider=embedding_provider)
    return job_vector, candidate_vectors


async def evaluate_resumes_for_job(
    session: AsyncSession,
    job: JobDescription,
    resumes: list[tuple[str, bytes]],
    *,
    llm: LLMProvider,
    embedding_provider: EmbeddingProvider,
) -> list[uuid.UUID]:
    """resumes is a list of (filename, pdf_bytes). Returns the created
    evaluation ids, in the same order as the input. A single failed
    resume (bad PDF, LLM error) fails the whole batch rather than
    silently skipping a candidate — a partially-evaluated job would be
    misleading to rank against."""
    if not resumes:
        return []

    parsed_candidates: list[_ParsedCandidate] = []
    for filename, pdf_bytes in resumes:
        try:
            parsed = parse_resume_pdf(pdf_bytes, filename=filename)
            extraction = await extract_resume(parsed.text, llm=llm)
        except AppError as exc:
            # The batch fails as a whole; say which file caused it.
            exc.context.setdefault("file_name", filename)
            raise
        parsed_candidates.append(
            _ParsedCandidate(filename=filename, raw_text=parsed.text, extraction=extraction)
        )

    job_extraction = _job_extraction_view(job)
    job_vector, candidate_vectors = await _embed_job_and_candidates(
        job_extraction, parsed_candidates, embedding_provider=embedding_provider
    )
    job_profile = JobProfile(
        required_skills=job_extraction.required_skills,
        preferred_skills=job_extraction.preferred_skills,
        required_experience_years=job_extraction.required_experience_years,
        education_requirements=job_extraction.education_requirements,
        domains=job_extraction.domains,
        keywords=job_extraction.keywords,
        responsibilities=job_extraction.responsibilities,
        embedding=job_vector or None,
    )

    evaluation_ids: list[uuid.UUID] = []
    for parsed, candidate_vector in zip(parsed_candidates, candidate_vectors):
        extraction = parsed.extraction
        candidate_months = _relevant_experience_months(extraction, job_extraction)
        candidate_education_text = [
            f"{entry.degree or ''} {entry.field or ''}".strip() for entry in extraction.education
        ]
        candidate_profile = CandidateProfile(
            skills=_candidate_skill_pool(extraction),
            experience_months=candidate_months,
            education=candidate_education_text,
            project_text=_candidate_work_text(extraction),
            embedding=candidate_vector or None,
        )
        match = score_candidate(candidate_profile, job_profile)
        evaluation = await evaluate_candidate(extraction, job_extraction, match, llm=llm)

        candidate_row = await get_or_create_candidate(
            session,
            full_name=extraction.name or "Unknown Candidate",
            email=extraction.email,
            phone=extraction.phone,
        )
        await create_resume(
            session,
            candidate_id=candidate_row.id,
            file_name=parsed.filename,
            raw_text=parsed.raw_text,
            extraction=extraction,
            extraction_version=RESUME_EXTRACTION_PROMPT_VERSION,
            llm_model=llm.model_name,
        )
        evaluation_row = await create_evaluation(
            session,
            candidate_id=candidate_row.id,
            job_description_id=job.id,
            match=match,
            evaluation=evaluation,
            scoring_version=SCORING_VERSION,
        )
        evaluation_ids.append(evaluation_row.id)

    await session.commit()
    return evaluation_ids
