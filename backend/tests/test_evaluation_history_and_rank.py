"""Re-scoring, history and rank, against a real Postgres database."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.domain.scoring import MatchResult
from app.main import app
from app.models.candidate import Candidate
from app.models.evaluation import Evaluation
from app.repositories.evaluation_repository import (
    create_evaluation,
    delete_evaluation,
    get_evaluation_rank,
    list_ranked_evaluations,
)
from app.repositories.job_repository import list_jobs
from app.schemas.evaluation import CandidateEvaluation, FitLevel
from tests.test_evaluation_repository_ranking import _add_evaluation, _make_job


def _match(final: float = 0.5) -> MatchResult:
    return MatchResult(
        skill_score=0.5, experience_score=0.5, education_score=0.5, semantic_score=0.5,
        project_score=0.5, final_score=final, matched_skills=[], missing_required_skills=[],
        matched_preferred_skills=[],
    )


def _evaluation(score: float) -> CandidateEvaluation:
    return CandidateEvaluation(score=score, fit_level=FitLevel.MODERATE_FIT, recommendation="r")


async def _candidate(session: AsyncSession, name: str) -> Candidate:
    candidate = Candidate(full_name=name, email=None)
    session.add(candidate)
    await session.flush()
    return candidate


async def _get(session: AsyncSession, url: str):
    async def _override_get_db():
        yield session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get(url)
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_rescoring_same_version_updates_in_place_instead_of_failing(
    db_session: AsyncSession,
) -> None:
    job = await _make_job(db_session)
    person = await _candidate(db_session, "Repeat Person")

    first = await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(4.0), scoring_version="v2",
    )
    second = await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(8.5), scoring_version="v2",
    )

    assert second.id == first.id
    assert float(second.overall_score) == 8.5
    count = (
        await db_session.execute(
            select(func.count(Evaluation.id)).where(Evaluation.job_description_id == job.id)
        )
    ).scalar_one()
    assert count == 1


@pytest.mark.asyncio
async def test_ranking_shows_only_the_latest_evaluation_per_candidate(
    db_session: AsyncSession,
) -> None:
    job = await _make_job(db_session)
    person = await _candidate(db_session, "Rescored Person")
    await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(4.0), scoring_version="v1",
    )
    await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(8.5), scoring_version="v2",
    )
    await _add_evaluation(db_session, job.id, full_name="Someone Else", overall_score=6.0)

    rows, total = await list_ranked_evaluations(
        db_session, job_description_id=job.id, limit=10, offset=0
    )

    assert total == 2
    assert [(row.candidate_name, row.score) for row in rows] == [
        ("Rescored Person", 8.5),
        ("Someone Else", 6.0),
    ]
    assert [row.evaluation_count for row in rows] == [2, 1]

    jobs = {summary.job_id: summary for summary in await list_jobs(db_session)}
    assert jobs[job.id].candidate_count == 2


@pytest.mark.asyncio
async def test_rank_of_one_evaluation_matches_the_ranking(db_session: AsyncSession) -> None:
    job = await _make_job(db_session)
    await _add_evaluation(db_session, job.id, full_name="Top", overall_score=9.0)
    middle = await _add_evaluation(db_session, job.id, full_name="Middle", overall_score=6.0)
    await _add_evaluation(db_session, job.id, full_name="Bottom", overall_score=3.0)

    assert await get_evaluation_rank(
        db_session, job_description_id=job.id, evaluation_id=middle.id
    ) == (2, 3)

    response = await _get(db_session, f"/api/v1/evaluations/{middle.id}")
    body = response.json()
    assert body["rank"] == 2
    assert body["rank_total"] == 3


@pytest.mark.asyncio
async def test_superseded_evaluation_has_no_rank(db_session: AsyncSession) -> None:
    job = await _make_job(db_session)
    person = await _candidate(db_session, "Rescored Person")
    old = await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(4.0), scoring_version="v1",
    )
    await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(8.5), scoring_version="v2",
    )

    response = await _get(db_session, f"/api/v1/evaluations/{old.id}")
    assert response.status_code == 200
    assert response.json()["rank"] is None


@pytest.mark.asyncio
async def test_delete_removes_history_so_an_old_score_cannot_resurface(
    db_session: AsyncSession,
) -> None:
    job = await _make_job(db_session)
    person = await _candidate(db_session, "Rescored Person")
    await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(4.0), scoring_version="v1",
    )
    current = await create_evaluation(
        db_session, candidate_id=person.id, job_description_id=job.id,
        match=_match(), evaluation=_evaluation(8.5), scoring_version="v2",
    )

    assert await delete_evaluation(db_session, current.id) is True

    rows, total = await list_ranked_evaluations(
        db_session, job_description_id=job.id, limit=10, offset=0
    )
    assert total == 0
    assert rows == []
