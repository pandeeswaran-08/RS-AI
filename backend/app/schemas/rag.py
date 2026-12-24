from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class LiteratureSearchRequest(BaseModel):
    """Payload for querying PubMed and Europe PMC and caching papers locally."""

    model_config = ConfigDict(str_strip_whitespace=True)

    query: str = Field(..., min_length=2, max_length=400)
    max_results: int = Field(default=8, ge=1, le=25)
    sources: list[Literal["pubmed", "europepmc"]] = Field(
        default_factory=lambda: ["pubmed", "europepmc"]
    )


class PublicationRead(BaseModel):
    """Serialized publication record stored in SQLite."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    pmid: str | None = None
    doi: str | None = None
    title: str
    authors: str
    abstract: str
    journal: str
    publication_year: int | None = None
    publication_date: str
    source: str
    source_url: str | None = None
    tissue_tags: str = ""
    organism_tags: str = ""
    cell_type_tags: str = ""
    is_open_access: bool = False
    created_at: datetime


class PublicationListData(BaseModel):
    items: list[PublicationRead]
    total: int
    skip: int
    limit: int
    open_access_count: int = 0


class LiteratureSearchData(BaseModel):
    publications: list[PublicationRead]
    source_counts: dict[str, int]
    warnings: list[str] = Field(default_factory=list)
    used_cache_fallback: bool = False


class RAGQueryRequest(BaseModel):
    """Request payload for running an end-to-end SQLite FTS5 RAG query."""

    model_config = ConfigDict(str_strip_whitespace=True)

    project_id: int = Field(..., ge=1)
    research_question: str = Field(..., min_length=4, max_length=1500)
    tissue_type: str = Field(default="", max_length=120)
    organism: str = Field(default="", max_length=120)
    disease_context: str = Field(default="", max_length=200)
    cell_types: list[str] = Field(default_factory=list)
    maximum_publications: int = Field(default=8, ge=1, le=20)
    fetch_external: bool = True


class EvidenceChunkRead(BaseModel):
    chunk_id: int
    publication_id: int
    chunk_index: int
    chunk_text: str
    title: str
    pmid: str | None = None
    doi: str | None = None
    source_url: str | None = None
    relevance_score: float


class RAGQueryData(BaseModel):
    query_id: int
    retrieved_publications: list[PublicationRead]
    evidence_chunks: list[EvidenceChunkRead]
    relevance_scores: dict[int, float]
    source_references: list[dict[str, Any]]
    grounded_summary: str
    used_llm: bool = False
    used_cache_fallback: bool = False
    warnings: list[str] = Field(default_factory=list)


class AgentRunRequest(BaseModel):
    """Request payload for launching the sequential 8-agent LangGraph workflow."""

    model_config = ConfigDict(str_strip_whitespace=True)

    project_id: int = Field(..., ge=1)
    research_question: str = Field(..., min_length=4, max_length=1500)
    dataset_id: int | None = Field(default=None, ge=1)
    research_context: dict[str, Any] = Field(default_factory=dict)
    max_publications: int = Field(default=8, ge=1, le=20)


class AgentOutputRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_run_id: int
    agent_name: str
    output_type: str
    output_json: str
    execution_status: str
    created_at: datetime


class EvidenceRecordRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    agent_run_id: int
    publication_id: int
    chunk_id: int
    evidence_type: str
    relevance_score: float
    claim_text: str
    supporting_text: str
    created_at: datetime


class AgentRunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    research_query_id: int | None = None
    dataset_id: int | None = None
    status: str
    current_agent: str | None = None
    execution_summary: str | None = None
    error_message: str | None = None
    started_at: datetime
    created_at: datetime
    completed_at: datetime | None = None


class AgentRunExecutionData(BaseModel):
    run: AgentRunRead
    query_id: int
    research_summary: dict[str, Any]
    citation_report: dict[str, Any]
    execution_logs: list[str]
    warnings: list[str] = Field(default_factory=list)
