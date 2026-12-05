import logging
import uuid

from fastapi import APIRouter, status

from app.api.deps import DbSession
from app.core.exceptions import NotFoundError
from app.repositories.evaluation_repository import (
    delete_evaluation,
    get_evaluation_detail,
    get_evaluation_rank,
)
from app.schemas.evaluation import EvaluationDetail, ScoreBreakdown

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/evaluations", tags=["evaluations"])


@router.get("/{evaluation_id}", response_model=EvaluationDetail, status_code=status.HTTP_200_OK)
async def get_evaluation_route(evaluation_id: uuid.UUID, db: DbSession) -> EvaluationDetail:
    row = await get_evaluation_detail(db, evaluation_id)
    if row is None:
        raise NotFoundError(f"Evaluation {evaluation_id} was not found.")

    explanation = row.llm_explanation
    rank = await get_evaluation_rank(
        db, job_description_id=row.job_id, evaluation_id=row.evaluation_id
    )
    return EvaluationDetail(
        evaluation_id=row.evaluation_id,
        candidate_id=row.candidate_id,
        candidate_name=row.candidate_name,
        job_id=row.job_id,
        job_title=row.job_title,
        rank=rank[0] if rank else None,
        rank_total=rank[1] if rank else None,
        score=row.overall_score,
        fit_level=explanation.get("fit_level", ""),
        score_breakdown=ScoreBreakdown(
            skill_score=row.skill_score,
            experience_score=row.experience_score,
            education_score=row.education_score,
            semantic_score=row.semantic_score,
            project_score=row.project_score,
        ),
        matched_skills=explanation.get("matched_skills", []),
        missing_required_skills=explanation.get("missing_required_skills", []),
        matched_preferred_skills=explanation.get("matched_preferred_skills", []),
        strengths=explanation.get("strengths", []),
        relevant_experience=explanation.get("relevant_experience", []),
        concerns=explanation.get("concerns", []),
        recommendation=explanation.get("recommendation", ""),
        created_at=row.created_at,
    )


@router.delete("/{evaluation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_evaluation_route(evaluation_id: uuid.UUID, db: DbSession) -> None:
    deleted = await delete_evaluation(db, evaluation_id)
    if not deleted:
        raise NotFoundError(f"Evaluation {evaluation_id} was not found.")
