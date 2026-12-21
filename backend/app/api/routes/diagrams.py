from fastapi import APIRouter

from app.schemas.diagram import DiagramResponse
from app.services.diagrams import get_example_diagram

router = APIRouter()


@router.get("/diagram", response_model=DiagramResponse, summary="获取示例类图")
def get_diagram() -> DiagramResponse:
    """Return a fresh example. Edits are not persisted."""
    return get_example_diagram()
