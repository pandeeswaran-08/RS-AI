from contextlib import asynccontextmanager
import time

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.logging import get_logger, setup_logging
from app.database.connection import init_db
from app.utils.response import error_json_response, success_payload

settings = get_settings()
setup_logging(settings.LOG_LEVEL)
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite tables safely on startup without heavy background workers."""
    logger.info(
        "Starting %s (%s) in %s environment",
        settings.APP_NAME,
        settings.API_VERSION,
        settings.ENVIRONMENT,
    )
    init_db()
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


def create_app() -> FastAPI:
    """Create and configure the lightweight SpatialBioAI FastAPI application."""
    application = FastAPI(
        title=settings.APP_NAME,
        description=settings.APP_DESCRIPTION,
        version=settings.APP_VERSION,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    # Restricted CORS for local Vite frontend development and Vercel deployments
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_origin_regex=r"^https://[a-zA-Z0-9-]+\.vercel\.app$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @application.middleware("http")
    async def log_requests(request: Request, call_next):
        start_time = time.perf_counter()
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start_time) * 1000
        logger.info(
            "%s %s -> %d (%.2f ms)",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
        return response

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ):
        sanitized_errors = [
            {
                "field": ".".join(str(part) for part in err.get("loc", [])),
                "message": err.get("msg", "Invalid value"),
                "type": err.get("type", "validation_error"),
            }
            for err in exc.errors()
        ]
        return error_json_response(
            status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
            message="Request validation failed.",
            code="VALIDATION_ERROR",
            details=sanitized_errors,
        )

    @application.exception_handler(StarletteHTTPException)
    async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
        code_map = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            405: "METHOD_NOT_ALLOWED",
            409: "CONFLICT",
            503: "SERVICE_UNAVAILABLE",
        }
        return error_json_response(
            status_code=exc.status_code,
            message=str(exc.detail),
            code=code_map.get(exc.status_code, "HTTP_ERROR"),
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        logger.exception("Unhandled application error: %s", exc)
        return error_json_response(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            message="An internal server error occurred.",
            code="INTERNAL_SERVER_ERROR",
        )

    @application.get("/", include_in_schema=False)
    def root_index():
        """Helpful root discovery payload when visiting http://127.0.0.1:8000/."""
        return success_payload(
            data={
                "app_name": settings.APP_NAME,
                "api_version": settings.API_VERSION,
                "api_prefix": settings.API_V1_PREFIX,
                "docs_url": "/docs",
                "redoc_url": "/redoc",
                "health_url": f"{settings.API_V1_PREFIX}/health",
            },
            message=f"{settings.APP_NAME} is running. Open /docs for interactive API documentation.",
        )

    application.include_router(api_router, prefix=settings.API_V1_PREFIX)
    return application


app = create_app()
