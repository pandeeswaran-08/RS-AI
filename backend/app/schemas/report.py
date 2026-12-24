from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ReportHighlightSchema(BaseModel):
    label: str = Field(..., max_length=80)
    value: str = Field(..., max_length=120)


class ReportSectionSchema(BaseModel):
    id: str = Field(..., max_length=40)
    number: int = Field(..., ge=1, le=30)
    title: str = Field(..., max_length=180)
    content: str
    highlights: list[ReportHighlightSchema] | None = None


class ReportCreate(BaseModel):
    """Create and persist a structured 10-section research report."""

    model_config = ConfigDict(str_strip_whitespace=True)

    project_id: int = Field(..., ge=1)
    report_title: str = Field(..., min_length=2, max_length=300)
    report_status: Literal["Draft", "In Review", "Finalized"] = "Draft"
    dataset_name: str = Field(default="", max_length=255)
    author: str = Field(default="", max_length=200)
    word_count: int = Field(default=0, ge=0)
    citation_count: int = Field(default=0, ge=0)
    sections: list[ReportSectionSchema] = Field(default_factory=list)


class ReportCompileRequest(BaseModel):
    """Fast server-side report compilation from persisted project, dataset, and run/query data."""

    model_config = ConfigDict(str_strip_whitespace=True)

    project_id: int = Field(..., ge=1)
    dataset_id: int | None = Field(default=None, ge=1)
    agent_run_id: int | None = Field(default=None, ge=1)
    query_id: int | None = Field(default=None, ge=1)
    research_question: str = Field(default="", max_length=1500)
    report_title: str | None = Field(default=None, max_length=300)
    report_status: Literal["Draft", "In Review", "Finalized"] = "Finalized"


class ReportStatusUpdate(BaseModel):
    report_status: Literal["Draft", "In Review", "Finalized"]


class ReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    project_name: str
    report_title: str
    report_status: str
    dataset_name: str
    author: str
    word_count: int
    citation_count: int
    sections: list[ReportSectionSchema]
    created_at: datetime
