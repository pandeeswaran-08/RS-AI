from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.project import (
    ProjectCreate,
    ProjectListData,
    ProjectRead,
    ProjectStatus,
    ProjectUpdate,
)
from app.services import project_service
from app.utils.response import success_payload

router = APIRouter(prefix="/projects", tags=["Research Projects"])


@router.get(
    "",
    response_model=ApiResponse[ProjectListData],
    summary="List research projects",
)
def list_projects(
    project_status: ProjectStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve SQLite-backed research projects scoped to the current user."""
    items, total = project_service.list_projects(
        db,
        user_id=current_user.id,
        status=project_status,
        search=search,
        skip=skip,
        limit=limit,
    )
    data = ProjectListData(
        items=[ProjectRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )
    return success_payload(data=data, message="Projects retrieved successfully")


@router.post(
    "",
    response_model=ApiResponse[ProjectRead],
    status_code=status.HTTP_201_CREATED,
    summary="Create a new research project",
)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a research project persisted in SQLite."""
    project = project_service.create_project(
        db,
        user_id=current_user.id,
        payload=payload,
    )
    return success_payload(
        data=ProjectRead.model_validate(project),
        message="Project created successfully",
    )


@router.get(
    "/{project_id}",
    response_model=ApiResponse[ProjectRead],
    summary="Get a research project by ID",
)
def get_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve a single research project by ID."""
    project = project_service.get_project_by_id(
        db,
        project_id=project_id,
        user_id=current_user.id,
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research project {project_id} was not found.",
        )
    return success_payload(
        data=ProjectRead.model_validate(project),
        message="Project retrieved successfully",
    )


@router.put(
    "/{project_id}",
    response_model=ApiResponse[ProjectRead],
    summary="Update a research project",
)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update an existing research project by ID."""
    project = project_service.get_project_by_id(
        db,
        project_id=project_id,
        user_id=current_user.id,
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research project {project_id} was not found.",
        )
    updated = project_service.update_project(db, project=project, payload=payload)
    return success_payload(
        data=ProjectRead.model_validate(updated),
        message="Project updated successfully",
    )


@router.delete(
    "/{project_id}",
    response_model=ApiResponse[dict[str, int]],
    summary="Delete a research project",
)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a research project by ID."""
    project = project_service.get_project_by_id(
        db,
        project_id=project_id,
        user_id=current_user.id,
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research project {project_id} was not found.",
        )
    project_service.delete_project(db, project=project)
    return success_payload(
        data={"deleted_id": project_id},
        message="Project deleted successfully",
    )
