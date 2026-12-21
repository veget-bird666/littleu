from fastapi import APIRouter

from app.schemas.health import HealthResponse

router = APIRouter()


@router.get("/health", response_model=HealthResponse, summary="检查服务状态")
def health() -> HealthResponse:
    return HealthResponse(status="ok", name="LittleU")
