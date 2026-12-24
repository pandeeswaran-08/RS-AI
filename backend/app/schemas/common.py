from typing import Any, Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    """Standardized JSON response wrapper."""

    success: bool = True
    message: str
    data: T | None = None


class ErrorDetail(BaseModel):
    """Structured error metadata safe for API clients."""

    code: str
    details: Any = None


class ErrorResponse(BaseModel):
    """Standardized JSON error response."""

    success: bool = False
    message: str
    error: ErrorDetail


class HealthData(BaseModel):
    """Health check payload returned by GET /api/v1/health."""

    status: str = Field(..., examples=["healthy"])
    app_name: str = Field(..., examples=["SpatialBioAI API"])
    api_version: str = Field(..., examples=["v1"])
    database: str = Field(..., examples=["connected"])
