from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ProjectStatus = Literal["Active", "Completed", "In Review", "Draft"]


class ProjectCreate(BaseModel):
    """Payload for creating a new research project."""

    model_config = ConfigDict(str_strip_whitespace=True)

    project_name: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=4000)
    research_objective: str = Field(default="", max_length=2000)
    tissue_type: str = Field(..., min_length=2, max_length=120)
    organism: str = Field(default="Homo sapiens", min_length=2, max_length=120)
    research_context: str = Field(default="", max_length=200)
    status: ProjectStatus = "Active"


class ProjectUpdate(BaseModel):
    """Payload for updating an existing research project."""

    model_config = ConfigDict(str_strip_whitespace=True)

    project_name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    research_objective: str | None = Field(default=None, max_length=2000)
    tissue_type: str | None = Field(default=None, min_length=2, max_length=120)
    organism: str | None = Field(default=None, min_length=2, max_length=120)
    research_context: str | None = Field(default=None, max_length=200)
    status: ProjectStatus | None = None


class ProjectRead(BaseModel):
    """Serialized research project returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    project_name: str
    description: str
    research_objective: str
    tissue_type: str
    organism: str
    research_context: str
    status: str
    created_at: datetime
    updated_at: datetime


class ProjectListData(BaseModel):
    """Paginated list wrapper for research projects."""

    items: list[ProjectRead]
    total: int
    skip: int
    limit: int
