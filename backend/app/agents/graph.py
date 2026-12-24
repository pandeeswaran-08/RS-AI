from datetime import datetime, timezone
import json
import threading

import httpx
from fastapi import HTTPException, status
from langgraph.graph import END, START, StateGraph
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.citation_agent import run_citation_agent
from app.agents.literature_agent import run_literature_agent
from app.agents.pathway_agent import run_pathway_agent
from app.agents.query_agent import run_query_agent
from app.agents.spatial_evidence_agent import run_spatial_evidence_agent
from app.agents.state import AgentGraphState
from app.agents.synthesis_agent import run_synthesis_agent
from app.agents.tissue_context_agent import run_tissue_context_agent
from app.agents.validation_agent import run_validation_agent
from app.core.config import Settings
from app.core.logging import get_logger
from app.models.agent import AgentOutput, AgentRun
from app.models.project import ResearchProject
from app.models.rag import EvidenceRecord, ResearchQuery

logger = get_logger(__name__)

# Single-workflow lock ensures an 8 GB RAM Windows 11 laptop runs one RAG pipeline at a time
_WORKFLOW_EXECUTION_LOCK = threading.Lock()


def _route_after_context(state: AgentGraphState) -> str:
    """Conditional LangGraph edge: skip computational/validation steps if zero chunks exist."""
    chunks = state.get("retrieved_chunks") or []
    if len(chunks) > 0:
        return "has_evidence"
    return "no_evidence"


def build_agent_workflow_graph(
    *,
    db: Session,
    settings: Settings,
    http_client: httpx.Client | None = None,
):
    """Build and compile the sequential 8-agent LangGraph StateGraph."""
    builder = StateGraph(AgentGraphState)

    def node_query(state: AgentGraphState) -> dict:
        return run_query_agent(state)

    def node_literature(state: AgentGraphState) -> dict:
        return run_literature_agent(state, db=db, settings=settings, http_client=http_client)

    def node_tissue(state: AgentGraphState) -> dict:
        return run_tissue_context_agent(state, db=db, settings=settings)

    def node_spatial(state: AgentGraphState) -> dict:
        return run_spatial_evidence_agent(state, db=db)

    def node_pathway(state: AgentGraphState) -> dict:
        return run_pathway_agent(state, db=db)

    def node_validation(state: AgentGraphState) -> dict:
        return run_validation_agent(state)

    def node_skip_evidence(state: AgentGraphState) -> dict:
        outputs = list(state.get("agent_outputs") or [])
        for name in (
            "Spatial Evidence Agent",
            "Pathway Evidence Agent",
            "Evidence Validation Agent",
        ):
            outputs.append(
                {
                    "agent_name": name,
                    "execution_status": "Skipped",
                    "data": {"reason": "No retrieved literature chunks available to evaluate."},
                }
            )
        logs = list(state.get("execution_logs") or [])
        logs.append("[Workflow Router] Skipped spatial/pathway/validation agents (0 chunks retrieved).")
        return {
            "spatial_evidence_report": {
                "computational_spatial_analysis_available": False,
                "computational_status_message": "Skipped — no literature chunks retrieved.",
                "dataset_derived_observations": [],
                "literature_spatial_associations": [],
            },
            "pathway_evidence_report": {
                "computational_enrichment_executed": False,
                "status_note": "Skipped — no literature chunks retrieved.",
                "identified_pathways": [],
            },
            "validated_claims": [],
            "validation_summary": {
                "total_claims_evaluated": 0,
                "classification_counts": {
                    "Supporting": 0,
                    "Conflicting": 0,
                    "Indirect": 0,
                    "Insufficient": 0,
                },
            },
            "agent_outputs": outputs,
            "execution_logs": logs,
        }

    def node_synthesis(state: AgentGraphState) -> dict:
        return run_synthesis_agent(state, settings=settings)

    def node_citation(state: AgentGraphState) -> dict:
        return run_citation_agent(state, db=db)

    builder.add_node("research_query_agent", node_query)
    builder.add_node("literature_retrieval_agent", node_literature)
    builder.add_node("tissue_context_agent", node_tissue)
    builder.add_node("spatial_evidence_agent", node_spatial)
    builder.add_node("pathway_evidence_agent", node_pathway)
    builder.add_node("evidence_validation_agent", node_validation)
    builder.add_node("skip_evidence_nodes", node_skip_evidence)
    builder.add_node("research_synthesis_agent", node_synthesis)
    builder.add_node("citation_validation_agent", node_citation)

    builder.add_edge(START, "research_query_agent")
    builder.add_edge("research_query_agent", "literature_retrieval_agent")
    builder.add_edge("literature_retrieval_agent", "tissue_context_agent")

    builder.add_conditional_edges(
        "tissue_context_agent",
        _route_after_context,
        {
            "has_evidence": "spatial_evidence_agent",
            "no_evidence": "skip_evidence_nodes",
        },
    )

    builder.add_edge("spatial_evidence_agent", "pathway_evidence_agent")
    builder.add_edge("pathway_evidence_agent", "evidence_validation_agent")
    builder.add_edge("evidence_validation_agent", "research_synthesis_agent")
    builder.add_edge("skip_evidence_nodes", "research_synthesis_agent")
    builder.add_edge("research_synthesis_agent", "citation_validation_agent")
    builder.add_edge("citation_validation_agent", END)

    return builder.compile()


def execute_multi_agent_workflow(
    db: Session,
    *,
    user_id: int,
    project_id: int,
    research_question: str,
    dataset_id: int | None = None,
    research_context: dict | None = None,
    max_publications: int | None = None,
    settings: Settings,
    http_client: httpx.Client | None = None,
) -> tuple[AgentRun, AgentGraphState]:
    """
    Create an AgentRun record, execute the compiled LangGraph sequential workflow
    under a single-workflow lock, and persist AgentOutputs & EvidenceRecords in SQLite.
    """
    project = db.scalar(
        select(ResearchProject).where(
            ResearchProject.id == project_id,
            ResearchProject.user_id == user_id,
        )
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research project {project_id} was not found.",
        )

    context_data = dict(research_context or {})
    if not context_data.get("tissue_type"):
        context_data["tissue_type"] = project.tissue_type
    if not context_data.get("organism"):
        context_data["organism"] = project.organism
    if not context_data.get("disease_context"):
        context_data["disease_context"] = project.research_context

    query_row = ResearchQuery(
        project_id=project.id,
        question=research_question.strip(),
        search_context=json.dumps(context_data),
    )
    db.add(query_row)
    db.commit()
    db.refresh(query_row)

    now = datetime.now(timezone.utc)
    run = AgentRun(
        project_id=project.id,
        research_query_id=query_row.id,
        dataset_id=dataset_id,
        status="Running",
        current_agent="Research Query Agent",
        started_at=now,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    initial_state: AgentGraphState = {
        "run_id": run.id,
        "project_id": project.id,
        "research_query_id": query_row.id,
        "dataset_id": dataset_id,
        "research_question": research_question.strip(),
        "research_context": context_data,
        "max_publications": max_publications or settings.RAG_DEFAULT_MAX_PUBLICATIONS,
        "agent_outputs": [],
        "execution_logs": [],
        "warnings": [],
        "errors": [],
    }

    with _WORKFLOW_EXECUTION_LOCK:
        try:
            compiled = build_agent_workflow_graph(
                db=db,
                settings=settings,
                http_client=http_client,
            )
            final_state: AgentGraphState = compiled.invoke(initial_state)

            # Persist each agent output row
            for out in final_state.get("agent_outputs") or []:
                serialized = json.dumps(out.get("data") or {})
                db.add(
                    AgentOutput(
                        agent_run_id=run.id,
                        agent_name=str(out.get("agent_name", "Unknown Agent")),
                        output_type="json",
                        output_content=serialized[:2000],
                        output_json=serialized,
                        execution_status=str(out.get("execution_status", "Completed")),
                    )
                )

            # Persist validated EvidenceRecords linked to real SQLite publication_id & chunk_id
            for claim in final_state.get("validated_claims") or []:
                db.add(
                    EvidenceRecord(
                        agent_run_id=run.id,
                        publication_id=int(claim["publication_id"]),
                        chunk_id=int(claim["chunk_id"]),
                        evidence_type=str(claim["evidence_type"]),
                        relevance_score=float(claim.get("relevance_score", 0.0)),
                        claim_text=str(claim["claim_text"]),
                        supporting_text=str(claim["supporting_text"]),
                    )
                )

            synth = final_state.get("research_summary") or {}
            run.status = "Completed"
            run.current_agent = str(final_state.get("current_agent") or "Citation Validation Agent")
            run.execution_summary = str(synth.get("executive_summary") or "")
            run.completed_at = datetime.now(timezone.utc)
            db.add(run)
            db.commit()
            db.refresh(run)
            return run, final_state

        except Exception as exc:
            logger.exception("LangGraph agent workflow failed for run %d: %s", run.id, exc)
            run.status = "Error"
            run.error_message = str(exc)
            run.completed_at = datetime.now(timezone.utc)
            db.add(run)
            db.commit()
            db.refresh(run)
            raise
