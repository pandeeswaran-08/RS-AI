from typing import Any

from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse


def success_payload(
    data: Any = None,
    message: str = "Request completed successfully",
) -> dict[str, Any]:
    """Build a consistent JSON response envelope for API consumers."""
    return {
        "success": True,
        "message": message,
        "data": data,
    }


def error_payload(
    message: str,
    code: str = "REQUEST_ERROR",
    details: Any = None,
) -> dict[str, Any]:
    """Build a consistent error JSON envelope without exposing stack traces."""
    error_body: dict[str, Any] = {"code": code}
    if details is not None:
        error_body["details"] = details
    return {
        "success": False,
        "message": message,
        "error": error_body,
    }


def error_json_response(
    status_code: int,
    message: str,
    code: str = "REQUEST_ERROR",
    details: Any = None,
) -> JSONResponse:
    """Return a FastAPI JSONResponse matching the standard error contract."""
    return JSONResponse(
        status_code=status_code,
        content=jsonable_encoder(error_payload(message=message, code=code, details=details)),
    )
