"""POST /jobs/{id}/candidates error reporting, against a real database."""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.main import app
from app.services.embeddings.factory import get_embedding_provider
from app.services.llm.factory import get_llm_provider
from tests.factories.embeddings import FakeEmbeddingProvider
from tests.factories.llm import FakeLLMProvider
from tests.factories.pdf import make_image_only_pdf
from tests.test_evaluation_repository_ranking import _make_job


@pytest.mark.asyncio
async def test_failed_batch_names_the_file_that_failed(db_session: AsyncSession) -> None:
    job = await _make_job(db_session)

    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_llm_provider] = lambda: FakeLLMProvider([])
    app.dependency_overrides[get_embedding_provider] = lambda: FakeEmbeddingProvider()
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post(
                f"/api/v1/jobs/{job.id}/candidates",
                files=[("files", ("scanned.pdf", make_image_only_pdf(), "application/pdf"))],
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 422
    body = response.json()
    assert body["file_name"] == "scanned.pdf"
    assert isinstance(body["detail"], str)
