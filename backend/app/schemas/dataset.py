from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class DatasetRead(BaseModel):
    """
    Serialized dataset metadata returned by the API.
    Intentionally omits internal server filesystem storage_path.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    dataset_name: str
    file_format: str
    file_size: int
    tissue_type: str
    organism: str
    processing_status: str
    created_at: datetime


class DatasetListData(BaseModel):
    """Paginated list wrapper for datasets."""

    items: list[DatasetRead]
    total: int
    skip: int
    limit: int


class DatasetUploadData(BaseModel):
    """Upload response pairing saved SQLite record with lightweight header inspection."""

    dataset: DatasetRead
    inspection: dict[str, Any]


class DatasetPreviewData(BaseModel):
    """Sampled content preview read directly from an uploaded dataset on disk."""

    dataset: DatasetRead
    available_on_disk: bool
    preview: dict[str, Any]


class DatasetAnalysisData(BaseModel):
    """Lightweight computational summary processed directly from the uploaded file."""

    dataset: DatasetRead
    analysis: dict[str, Any]
