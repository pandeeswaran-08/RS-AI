from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.graph import execute_multi_agent_workflow
from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.agent import AgentOutput, AgentRun
from app.models.project import ResearchProject
from app.models.rag import EvidenceRecord
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.rag import (
    AgentOutputRead,
    AgentRunExecutionData,
    AgentRunRead,
    AgentRunRequest,
    EvidenceRecordRead,
)
from app.utils.response import success_payload

router = APIRouter(prefix="/agents", tags=["Multi-Agent Workflow"])


def _get_owned_run(db: Session, *, run_id: int, user_id: int) -> AgentRun:
    run = db.scalar(
        select(AgentRun)
        .join(ResearchProject, AgentRun.project_id == ResearchProject.id)
        .where(AgentRun.id == run_id, ResearchProject.user_id == user_id)
    )
    if run is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Agent run {run_id} was not found.",
        )
    return run


@router.post(
    "/run",
    response_model=ApiResponse[AgentRunExecutionData],
    status_code=status.HTTP_201_CREATED,
    summary="Run the sequential 8-agent LangGraph RAG workflow",
)
def start_agent_workflow(
    payload: AgentRunRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """Execute the full sequential LangGraph workflow and persist outputs & evidence."""
    run, final_state = execute_multi_agent_workflow(
        db,
        user_id=current_user.id,
        project_id=payload.project_id,
        research_question=payload.research_question,
        dataset_id=payload.dataset_id,
        research_context=payload.research_context,
        max_publications=payload.max_publications,
        settings=settings,
    )
    data = AgentRunExecutionData(
        run=AgentRunRead.model_validate(run),
        query_id=int(final_state["research_query_id"]),
        research_summary=dict(final_state.get("research_summary") or {}),
        citation_report=dict(final_state.get("citation_report") or {}),
        execution_logs=list(final_state.get("execution_logs") or []),
        warnings=list(final_state.get("warnings") or []),
    )
    return success_payload(data=data, message="Agent workflow completed successfully")


@router.get(
    "/runs",
    response_model=ApiResponse[list[AgentRunRead]],
    summary="List multi-agent workflow runs",
)
def list_agent_runs(
    project_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List agent workflow runs owned by the authenticated researcher."""
    stmt = (
        select(AgentRun)
        .join(ResearchProject, AgentRun.project_id == ResearchProject.id)
        .where(ResearchProject.user_id == current_user.id)
    )
    if project_id is not None:
        stmt = stmt.where(AgentRun.project_id == project_id)
    runs = list(db.scalars(stmt.order_by(AgentRun.id.desc()).limit(limit)).all())
    return success_payload(
        data=[AgentRunRead.model_validate(r) for r in runs],
        message="Agent runs retrieved successfully",
    )


@router.get(
    "/runs/{run_id}",
    response_model=ApiResponse[AgentRunRead],
    summary="Get an agent run by ID",
)
def get_agent_run(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve metadata and summary for a single agent run."""
    run = _get_owned_run(db, run_id=run_id, user_id=current_user.id)
    return success_payload(
        data=AgentRunRead.model_validate(run),
        message="Agent run retrieved successfully",
    )


@router.get(
    "/runs/{run_id}/outputs",
    response_model=ApiResponse[list[AgentOutputRead]],
    summary="Get per-agent execution outputs for a run",
)
def get_agent_run_outputs(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve ordered outputs from every agent step in the workflow run."""
    run = _get_owned_run(db, run_id=run_id, user_id=current_user.id)
    outputs = list(
        db.scalars(
            select(AgentOutput)
            .where(AgentOutput.agent_run_id == run.id)
            .order_by(AgentOutput.id.asc())
        ).all()
    )
    return success_payload(
        data=[AgentOutputRead.model_validate(o) for o in outputs],
        message="Agent outputs retrieved successfully",
    )


@router.get(
    "/runs/{run_id}/evidence",
    response_model=ApiResponse[list[EvidenceRecordRead]],
    summary="Get validated evidence records for an agent run",
)
def get_agent_run_evidence(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve source-grounded EvidenceRecords persisted for an agent run."""
    run = _get_owned_run(db, run_id=run_id, user_id=current_user.id)
    records = list(
        db.scalars(
            select(EvidenceRecord)
            .where(EvidenceRecord.agent_run_id == run.id)
            .order_by(EvidenceRecord.relevance_score.desc(), EvidenceRecord.id.asc())
        ).all()
    )
    return success_payload(
        data=[EvidenceRecordRead.model_validate(rec) for rec in records],
        message="Evidence records retrieved successfully",
    )
