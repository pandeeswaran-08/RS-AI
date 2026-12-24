from fastapi import APIRouter

from app.api.v1.endpoints import (
    agents,
    auth,
    datasets,
    health,
    literature,
    projects,
    rag,
    reports,
    research,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(projects.router)
api_router.include_router(datasets.router)
api_router.include_router(users.router)
api_router.include_router(literature.router)
api_router.include_router(rag.router)
api_router.include_router(agents.router)
api_router.include_router(research.router)
api_router.include_router(reports.router)
