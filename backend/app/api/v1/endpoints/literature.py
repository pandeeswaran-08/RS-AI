from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.database.connection import get_db
from app.literature import service as literature_service
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.rag import (
    LiteratureSearchData,
    LiteratureSearchRequest,
    PublicationListData,
    PublicationRead,
)
from app.utils.response import success_payload

router = APIRouter(prefix="/literature", tags=["Scientific Literature"])


@router.post(
    "/search",
    response_model=ApiResponse[LiteratureSearchData],
    summary="Search PubMed & Europe PMC and cache results locally",
)
def search_literature(
    payload: LiteratureSearchRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    _current_user: User = Depends(get_current_user),
):
    """Query NCBI PubMed and Europe PMC, deduplicate, cache, and index into FTS5."""
    outcome = literature_service.search_and_cache_literature(
        db,
        query=payload.query,
        max_results=payload.max_results,
        sources=list(payload.sources),
        settings=settings,
    )
    data = LiteratureSearchData(
        publications=[PublicationRead.model_validate(p) for p in outcome.publications],
        source_counts=outcome.source_counts,
        warnings=outcome.warnings,
        used_cache_fallback=outcome.used_cache_fallback,
    )
    return success_payload(
        data=data,
        message=(
            "Returned cached literature due to external API fallback"
            if outcome.used_cache_fallback
            else "Literature retrieved and indexed successfully"
        ),
    )


@router.get(
    "",
    response_model=ApiResponse[PublicationListData],
    summary="List cached scientific publications",
)
def list_publications(
    search: str | None = Query(default=None, max_length=200),
    source: str | None = Query(default=None, max_length=40),
    open_access_only: bool = Query(default=False),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    """List publications cached in SQLite with optional search/source filters."""
    items, total, oa_count = literature_service.list_cached_publications(
        db,
        search=search,
        source=source,
        open_access_only=open_access_only,
        skip=skip,
        limit=limit,
    )
    data = PublicationListData(
        items=[PublicationRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
        open_access_count=oa_count,
    )
    return success_payload(data=data, message="Cached publications retrieved successfully")


@router.get(
    "/{publication_id}",
    response_model=ApiResponse[PublicationRead],
    summary="Get cached publication details by ID",
)
def get_publication(
    publication_id: int,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
):
    """Retrieve a single publication record from SQLite by ID."""
    pub = literature_service.get_publication_by_id(db, publication_id=publication_id)
    if pub is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Publication {publication_id} was not found.",
        )
    return success_payload(
        data=PublicationRead.model_validate(pub),
        message="Publication retrieved successfully",
    )
