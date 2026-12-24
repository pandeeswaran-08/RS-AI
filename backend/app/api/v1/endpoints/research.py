import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.agent import AgentOutput, AgentRun
from app.models.project import ResearchProject
from app.models.publication import Publication
from app.models.rag import EvidenceRecord, ResearchQuery
from app.models.user import User
from app.rag.retriever import FTS5BM25Retriever
from app.schemas.common import ApiResponse
from app.schemas.rag import PublicationRead
from app.utils.response import success_payload

router = APIRouter(prefix="/research", tags=["Research Results"])


@router.get(
    "/queries",
    response_model=ApiResponse[list[dict]],
    summary="List persisted research questions for the signed-in user",
)
def list_research_queries(
    project_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return recent persisted research questions with linked run status & evidence counts."""
    stmt = (
        select(ResearchQuery, ResearchProject.project_name)
        .join(ResearchProject, ResearchQuery.project_id == ResearchProject.id)
        .where(ResearchProject.user_id == current_user.id)
    )
    if project_id is not None:
        stmt = stmt.where(ResearchQuery.project_id == project_id)

    rows = db.execute(
        stmt.order_by(ResearchQuery.id.desc()).limit(limit)
    ).all()

    query_ids = [q.id for q, _ in rows]
    runs_by_qid: dict[int, AgentRun] = {}
    ev_counts_by_run: dict[int, int] = {}
    if query_ids:
        runs = list(
            db.scalars(
                select(AgentRun)
                .where(AgentRun.research_query_id.in_(query_ids))
                .order_by(AgentRun.id.desc())
            ).all()
        )
        for run in runs:
            if run.research_query_id and run.research_query_id not in runs_by_qid:
                runs_by_qid[run.research_query_id] = run

        run_ids = [r.id for r in runs_by_qid.values()]
        if run_ids:
            count_rows = db.execute(
                select(
                    EvidenceRecord.agent_run_id,
                    func.count(func.distinct(EvidenceRecord.publication_id)),
                )
                .where(EvidenceRecord.agent_run_id.in_(run_ids))
                .group_by(EvidenceRecord.agent_run_id)
            ).all()
            ev_counts_by_run = {int(rid): int(cnt) for rid, cnt in count_rows}

    items: list[dict] = []
    for q_row, project_name in rows:
        linked_run = runs_by_qid.get(q_row.id)
        items.append(
            {
                "query_id": q_row.id,
                "project_id": q_row.project_id,
                "project_name": project_name,
                "question": q_row.question,
                "status": linked_run.status if linked_run else "Indexed",
                "agent_run_id": linked_run.id if linked_run else None,
                "linked_citations": (
                    ev_counts_by_run.get(linked_run.id, 0) if linked_run else 0
                ),
                "created_at": q_row.created_at.isoformat(),
            }
        )
    return success_payload(data=items, message="Research queries retrieved successfully")


def _get_owned_query(db: Session, *, query_id: int, user_id: int) -> ResearchQuery:
    row = db.scalar(
        select(ResearchQuery)
        .join(ResearchProject, ResearchQuery.project_id == ResearchProject.id)
        .where(ResearchQuery.id == query_id, ResearchProject.user_id == user_id)
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research query {query_id} was not found.",
        )
    return row


@router.get(
    "/{query_id}/summary",
    response_model=ApiResponse[dict],
    summary="Get persisted synthesis summary for a research query",
)
def get_research_summary(
    query_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve persisted research synthesis summary and citation validation metrics."""
    query_row = _get_owned_query(db, query_id=query_id, user_id=current_user.id)
    latest_run = db.scalar(
        select(AgentRun)
        .where(AgentRun.research_query_id == query_row.id)
        .order_by(AgentRun.id.desc())
    )

    if latest_run is not None:
        synth_out = db.scalar(
            select(AgentOutput).where(
                AgentOutput.agent_run_id == latest_run.id,
                AgentOutput.agent_name == "Research Synthesis Agent",
            )
        )
        cit_out = db.scalar(
            select(AgentOutput).where(
                AgentOutput.agent_run_id == latest_run.id,
                AgentOutput.agent_name == "Citation Validation Agent",
            )
        )
        synth_data = json.loads(synth_out.output_json) if synth_out else {}
        cit_data = json.loads(cit_out.output_json) if cit_out else {}
        return success_payload(
            data={
                "query_id": query_row.id,
                "question": query_row.question,
                "agent_run_id": latest_run.id,
                "status": latest_run.status,
                "summary": synth_data,
                "citation_validation": cit_data,
            },
            message="Research summary retrieved successfully",
        )

    # Fallback for standalone /rag/query runs without an agent run
    hits = FTS5BM25Retriever().retrieve(db, query=query_row.question, top_k=5)
    return success_payload(
        data={
            "query_id": query_row.id,
            "question": query_row.question,
            "agent_run_id": None,
            "status": "RetrievalOnly",
            "summary": {
                "executive_summary": (
                    " ".join(h.chunk_text for h in hits[:2])
                    if hits
                    else "No indexed evidence chunks available for this query."
                ),
            },
            "citation_validation": None,
        },
        message="Research summary retrieved successfully",
    )


@router.get(
    "/{query_id}/references",
    response_model=ApiResponse[list[PublicationRead]],
    summary="Get verified publication references for a research query",
)
def get_research_references(
    query_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve persisted source publications backing a research query."""
    query_row = _get_owned_query(db, query_id=query_id, user_id=current_user.id)
    latest_run = db.scalar(
        select(AgentRun)
        .where(AgentRun.research_query_id == query_row.id)
        .order_by(AgentRun.id.desc())
    )

    pub_ids: list[int] = []
    if latest_run is not None:
        ev_rows = list(
            db.scalars(
                select(EvidenceRecord).where(EvidenceRecord.agent_run_id == latest_run.id)
            ).all()
        )
        pub_ids = list(dict.fromkeys(r.publication_id for r in ev_rows))

    if not pub_ids:
        hits = FTS5BM25Retriever().retrieve(db, query=query_row.question, top_k=8)
        pub_ids = list(dict.fromkeys(h.publication_id for h in hits))

    if not pub_ids:
        return success_payload(data=[], message="No references linked to this query")

    pubs = list(
        db.scalars(select(Publication).where(Publication.id.in_(pub_ids))).all()
    )
    return success_payload(
        data=[PublicationRead.model_validate(p) for p in pubs],
        message="Research references retrieved successfully",
    )
