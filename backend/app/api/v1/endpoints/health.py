from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.connection import check_db_connection, get_db
from app.schemas.common import ApiResponse, HealthData
from app.utils.response import error_json_response, success_payload

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=ApiResponse[HealthData],
    summary="Health and database connectivity check",
)
def health_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> JSONResponse:
    """Verify API availability and live SQLite database connectivity."""
    db_connected = check_db_connection(db)
    payload = HealthData(
        status="healthy" if db_connected else "degraded",
        app_name=settings.APP_NAME,
        api_version=settings.API_VERSION,
        database="connected" if db_connected else "disconnected",
    )

    if not db_connected:
        return error_json_response(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            message="Database connectivity check failed.",
            code="DATABASE_UNAVAILABLE",
            details=payload.model_dump(),
        )

    return JSONResponse(
        status_code=status.HTTP_200_OK,
        content=success_payload(
            data=payload.model_dump(),
            message="Service is healthy",
        ),
    )
