from typing import Any, TypedDict

from pydantic import BaseModel, Field


class SearchPlan(BaseModel):
    """Structured output of Agent 1 (Research Query Agent)."""

    original_question: str
    biological_entities: list[str] = Field(default_factory=list)
    tissue_type: str = ""
    organism: str = ""
    disease_context: str = ""
    cell_types: list[str] = Field(default_factory=list)
    primary_query: str
    fallback_queries: list[str] = Field(default_factory=list)


class AgentGraphState(TypedDict, total=False):
    """Shared typed state passed sequentially across all 8 LangGraph agent nodes."""

    # Inputs
    run_id: int
    project_id: int
    research_query_id: int
    dataset_id: int | None
    research_question: str
    research_context: dict[str, Any]
    max_publications: int

    # Agent 1: Research Query Agent
    search_plan: dict[str, Any]

    # Agent 2: Literature Retrieval Agent
    retrieved_publications: list[dict[str, Any]]
    retrieved_chunks: list[dict[str, Any]]
    used_cache_fallback: bool

    # Agent 3: Tissue & Cell Context Agent
    tissue_context_report: dict[str, Any]

    # Agent 4: Spatial Evidence Agent
    spatial_evidence_report: dict[str, Any]

    # Agent 5: Pathway Evidence Agent
    pathway_evidence_report: dict[str, Any]

    # Agent 6: Evidence Validation Agent
    validated_claims: list[dict[str, Any]]
    validation_summary: dict[str, Any]

    # Agent 7: Research Synthesis Agent
    research_summary: dict[str, Any]

    # Agent 8: Citation Validation Agent
    citation_report: dict[str, Any]

    # Workflow tracking
    current_agent: str
    agent_outputs: list[dict[str, Any]]
    execution_logs: list[str]
    warnings: list[str]
    errors: list[str]
