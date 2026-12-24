from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.dataset import (
    DatasetAnalysisData,
    DatasetListData,
    DatasetPreviewData,
    DatasetRead,
    DatasetUploadData,
)
from app.services import dataset_service
from app.utils.response import success_payload

router = APIRouter(prefix="/datasets", tags=["Datasets"])


@router.get(
    "",
    response_model=ApiResponse[DatasetListData],
    summary="List datasets",
)
def list_datasets(
    project_id: int | None = Query(default=None, ge=1),
    file_format: str | None = Query(default=None, max_length=20),
    processing_status: str | None = Query(default=None, max_length=32),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve dataset metadata records owned by the authenticated user."""
    items, total = dataset_service.list_datasets(
        db,
        user_id=current_user.id,
        project_id=project_id,
        file_format=file_format,
        processing_status=processing_status,
        skip=skip,
        limit=limit,
    )
    data = DatasetListData(
        items=[DatasetRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )
    return success_payload(data=data, message="Datasets retrieved successfully")


@router.post(
    "/upload",
    response_model=ApiResponse[DatasetUploadData],
    status_code=status.HTTP_201_CREATED,
    summary="Upload and inspect a spatial dataset file",
)
async def upload_dataset_file(
    project_id: int = Form(..., ge=1),
    tissue_type: str = Form(default="", max_length=120),
    organism: str = Form(default="", max_length=120),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """
    Validate, stream to local storage, inspect lightweight header metadata,
    and register a dataset in SQLite.
    """
    dataset, inspection = await dataset_service.upload_dataset(
        db,
        user_id=current_user.id,
        project_id=project_id,
        file=file,
        tissue_type=tissue_type,
        organism=organism,
        settings=settings,
    )
    data = DatasetUploadData(
        dataset=DatasetRead.model_validate(dataset),
        inspection=inspection,
    )
    return success_payload(data=data, message="Dataset uploaded and validated successfully")


@router.get(
    "/{dataset_id}",
    response_model=ApiResponse[DatasetRead],
    summary="Get dataset metadata by ID",
)
def get_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve metadata for a single dataset by ID."""
    dataset = dataset_service.get_dataset_by_id(
        db,
        dataset_id=dataset_id,
        user_id=current_user.id,
    )
    if dataset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dataset {dataset_id} was not found.",
        )
    return success_payload(
        data=DatasetRead.model_validate(dataset),
        message="Dataset retrieved successfully",
    )


@router.get(
    "/{dataset_id}/preview",
    response_model=ApiResponse[DatasetPreviewData],
    summary="Read sample rows, columns, or image dimensions from an uploaded dataset",
)
def preview_dataset_contents(
    dataset_id: int,
    max_rows: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """Stream and read sample dataset contents on disk without loading full files into RAM."""
    dataset = dataset_service.get_dataset_by_id(
        db,
        dataset_id=dataset_id,
        user_id=current_user.id,
    )
    if dataset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dataset {dataset_id} was not found.",
        )
    available_on_disk, preview = dataset_service.read_dataset_preview(
        dataset,
        settings=settings,
        max_rows=max_rows,
    )
    return success_payload(
        data=DatasetPreviewData(
            dataset=DatasetRead.model_validate(dataset),
            available_on_disk=available_on_disk,
            preview=preview,
        ),
        message=(
            "Dataset preview read from file"
            if available_on_disk
            else "Dataset record found (file unavailable on disk)"
        ),
    )


@router.post(
    "/{dataset_id}/analyze",
    response_model=ApiResponse[DatasetAnalysisData],
    summary="Process uploaded dataset into spatial, gene, and cluster metrics",
)
def analyze_uploaded_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """Compute lightweight gene expression, cluster breakdown, and coordinate summaries."""
    dataset = dataset_service.get_dataset_by_id(
        db,
        dataset_id=dataset_id,
        user_id=current_user.id,
    )
    if dataset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dataset {dataset_id} was not found.",
        )
    analysis = dataset_service.analyze_dataset_file(
        db,
        dataset=dataset,
        settings=settings,
    )
    return success_payload(
        data=DatasetAnalysisData(
            dataset=DatasetRead.model_validate(dataset),
            analysis=analysis,
        ),
        message=(
            "Dataset processed successfully"
            if analysis.get("processed")
            else "Dataset file checked"
        ),
    )


@router.delete(
    "/{dataset_id}",
    response_model=ApiResponse[dict[str, int]],
    summary="Delete a dataset and its stored file",
)
def delete_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """Remove a dataset record and clean up its local uploaded file."""
    dataset = dataset_service.get_dataset_by_id(
        db,
        dataset_id=dataset_id,
        user_id=current_user.id,
    )
    if dataset is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dataset {dataset_id} was not found.",
        )
    dataset_service.delete_dataset(db, dataset=dataset, settings=settings)
    return success_payload(
        data={"deleted_id": dataset_id},
        message="Dataset deleted successfully",
    )
