from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.state import AgentGraphState
from app.models.analysis import AnalysisJob
from app.rag.retriever import FTS5BM25Retriever

_SPATIAL_TERMS = (
    "spatial", "neighborhood", "microenvironment", "co-localization",
    "co-occurrence", "niche", "infiltration", "border", "margin", "tls",
    "tertiary lymphoid", "stroma", "zone", "architecture",
)


def run_spatial_evidence_agent(state: AgentGraphState, *, db: Session) -> dict:
    """
    Agent 4 – Spatial Evidence Agent:
    Inspects SQLite computational spatial analysis status, retrieves literature chunks
    specifically covering cellular neighborhoods/spatial organization, and distinguishes
    literature evidence from dataset-derived spatial computations.
    """
    project_id = int(state["project_id"])
    dataset_id = state.get("dataset_id")
    plan = state.get("search_plan") or {}
    pubs = list(state.get("retrieved_publications") or [])
    pub_ids = [p["id"] for p in pubs]

    jobs_stmt = select(AnalysisJob).where(AnalysisJob.project_id == project_id)
    if dataset_id is not None:
        jobs_stmt = jobs_stmt.where(AnalysisJob.dataset_id == dataset_id)
    jobs = list(db.scalars(jobs_stmt).all())
    completed_jobs = [j for j in jobs if j.status == "Completed"]

    computational_available = len(completed_jobs) > 0
    computational_status_message = (
        f"{len(completed_jobs)} completed spatial analysis job(s) found."
        if computational_available
        else "Computational spatial analysis pipeline is not yet available or executed for this project/dataset."
    )

    retriever = FTS5BM25Retriever()
    spatial_query = f"{plan.get('primary_query', '')} spatial cellular neighborhood microenvironment"
    spatial_chunks = retriever.retrieve(
        db,
        query=spatial_query,
        top_k=6,
        publication_ids=pub_ids or None,
    )

    literature_associations = []
    for ch in spatial_chunks:
        lower_txt = ch.chunk_text.lower()
        matched_terms = [t for t in _SPATIAL_TERMS if t in lower_txt]
        if matched_terms:
            literature_associations.append(
                {
                    "publication_id": ch.publication_id,
                    "chunk_id": ch.chunk_id,
                    "pmid": ch.pmid,
                    "doi": ch.doi,
                    "spatial_terms": matched_terms,
                    "excerpt": ch.chunk_text,
                    "evidence_origin": "literature",
                }
            )

    report = {
        "computational_spatial_analysis_available": computational_available,
        "computational_status_message": computational_status_message,
        "dataset_derived_observations": [],
        "literature_spatial_associations": literature_associations,
    }

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Spatial Evidence Agent",
            "execution_status": "Completed",
            "data": report,
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Spatial Evidence Agent] Computational spatial status={computational_available}; "
        f"found {len(literature_associations)} literature spatial excerpts."
    )

    return {
        "current_agent": "Spatial Evidence Agent",
        "spatial_evidence_report": report,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
