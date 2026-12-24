from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.project import ResearchProject
from app.schemas.project import ProjectCreate, ProjectUpdate


def list_projects(
    db: Session,
    *,
    user_id: int,
    status: str | None = None,
    search: str | None = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[ResearchProject], int]:
    """Return paginated projects owned by the given user along with total count."""
    conditions = [ResearchProject.user_id == user_id]

    if status:
        conditions.append(ResearchProject.status == status)

    if search:
        term = f"%{search.strip()}%"
        conditions.append(
            or_(
                ResearchProject.project_name.ilike(term),
                ResearchProject.tissue_type.ilike(term),
                ResearchProject.organism.ilike(term),
                ResearchProject.research_context.ilike(term),
            )
        )

    total_stmt = select(func.count(ResearchProject.id)).where(*conditions)
    total = int(db.scalar(total_stmt) or 0)

    items_stmt = (
        select(ResearchProject)
        .where(*conditions)
        .order_by(ResearchProject.updated_at.desc(), ResearchProject.id.desc())
        .offset(skip)
        .limit(limit)
    )
    items = list(db.scalars(items_stmt).all())
    return items, total


def get_project_by_id(
    db: Session,
    *,
    project_id: int,
    user_id: int,
) -> ResearchProject | None:
    """Fetch a single project by ID scoped to its owning user."""
    stmt = select(ResearchProject).where(
        ResearchProject.id == project_id,
        ResearchProject.user_id == user_id,
    )
    return db.scalar(stmt)


def create_project(
    db: Session,
    *,
    user_id: int,
    payload: ProjectCreate,
) -> ResearchProject:
    """Persist a new research project in SQLite."""
    project = ResearchProject(
        user_id=user_id,
        project_name=payload.project_name,
        description=payload.description,
        research_objective=payload.research_objective,
        tissue_type=payload.tissue_type,
        organism=payload.organism,
        research_context=payload.research_context,
        status=payload.status,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def update_project(
    db: Session,
    *,
    project: ResearchProject,
    payload: ProjectUpdate,
) -> ResearchProject:
    """Apply validated partial updates to an existing research project."""
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(project, field, value)

    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def delete_project(db: Session, *, project: ResearchProject) -> None:
    """Delete a research project and cascade dependent metadata records."""
    db.delete(project)
    db.commit()
