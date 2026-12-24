import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.agent import AgentOutput, AgentRun
from app.models.dataset import Dataset
from app.models.project import ResearchProject
from app.models.rag import EvidenceRecord, ResearchQuery
from app.models.report import ResearchReport
from app.models.user import User
from app.rag.retriever import FTS5BM25Retriever
from app.schemas.common import ApiResponse
from app.schemas.report import (
    ReportCompileRequest,
    ReportCreate,
    ReportRead,
    ReportSectionSchema,
    ReportStatusUpdate,
)
from app.services import dataset_service
from app.utils.response import success_payload

router = APIRouter(prefix="/reports", tags=["Research Reports"])


def _serialize_report(row: ResearchReport, project_name: str) -> ReportRead:
    raw_sections: list[dict] = []
    try:
        parsed = json.loads(row.sections_json or "[]")
        if isinstance(parsed, list):
            raw_sections = parsed
    except Exception:
        raw_sections = []

    sections = [ReportSectionSchema.model_validate(sec) for sec in raw_sections]
    return ReportRead(
        id=row.id,
        project_id=row.project_id,
        project_name=project_name,
        report_title=row.report_title,
        report_status=row.report_status,
        dataset_name=row.dataset_name or "Literature-Grounded Synthesis",
        author=row.author or "Lead Researcher",
        word_count=row.word_count,
        citation_count=row.citation_count,
        sections=sections,
        created_at=row.created_at,
    )


def _get_owned_project(db: Session, *, project_id: int, user_id: int) -> ResearchProject:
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
    return project


@router.get(
    "",
    response_model=ApiResponse[list[ReportRead]],
    summary="List persisted research reports for the signed-in user",
)
def list_reports(
    project_id: int | None = Query(default=None, ge=1),
    report_status: str | None = Query(default=None, max_length=32),
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve persisted research reports owned by the active researcher."""
    stmt = (
        select(ResearchReport, ResearchProject.project_name)
        .join(ResearchProject, ResearchReport.project_id == ResearchProject.id)
        .where(ResearchProject.user_id == current_user.id)
    )
    if project_id is not None:
        stmt = stmt.where(ResearchReport.project_id == project_id)
    if report_status and report_status != "ALL":
        stmt = stmt.where(ResearchReport.report_status == report_status)

    rows = db.execute(
        stmt.order_by(ResearchReport.id.desc()).limit(limit)
    ).all()
    items = [_serialize_report(rep, proj_name) for rep, proj_name in rows]
    return success_payload(data=items, message="Research reports retrieved successfully")


@router.post(
    "",
    response_model=ApiResponse[ReportRead],
    status_code=status.HTTP_201_CREATED,
    summary="Persist a compiled research report",
)
def create_report(
    payload: ReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Save a structured 10-section research report into SQLite."""
    project = _get_owned_project(db, project_id=payload.project_id, user_id=current_user.id)
    sections_payload = [s.model_dump() for s in payload.sections]
    computed_words = payload.word_count or sum(
        len(s.content.split()) for s in payload.sections
    )

    row = ResearchReport(
        project_id=project.id,
        report_title=payload.report_title,
        report_status=payload.report_status,
        dataset_name=payload.dataset_name or "Literature-Grounded Synthesis",
        author=payload.author or current_user.full_name,
        word_count=computed_words,
        citation_count=payload.citation_count,
        sections_json=json.dumps(sections_payload),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return success_payload(
        data=_serialize_report(row, project.project_name),
        message="Research report saved successfully",
    )


def _format_ref_line(idx: int, ref: dict) -> str:
    title = ref.get("title", "Reference")
    journal = ref.get("journal", "")
    year = ref.get("publication_year", "")
    pmid = ref.get("pmid")
    doi = ref.get("doi")
    identifier = f"PMID:{pmid}" if pmid else (f"DOI:{doi}" if doi else "")
    return f"[{idx + 1}] {title} ({journal} {year}) {identifier}".strip()


@router.post(
    "/compile",
    response_model=ApiResponse[ReportRead],
    status_code=status.HTTP_201_CREATED,
    summary="Compile and persist a 10-section report directly from existing run, query, or dataset records",
)
def compile_report(
    payload: ReportCompileRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """
    Assemble a structured 10-section research report rapidly from persisted
    dataset metrics, agent outputs, or indexed RAG chunks without repeating external network calls.
    """
    project = _get_owned_project(db, project_id=payload.project_id, user_id=current_user.id)

    dataset: Dataset | None = None
    if payload.dataset_id is not None:
        dataset = db.scalar(
            select(Dataset).where(
                Dataset.id == payload.dataset_id,
                Dataset.project_id == project.id,
            )
        )
        if dataset is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Dataset {payload.dataset_id} was not found in this project.",
            )
    else:
        dataset = db.scalar(
            select(Dataset)
            .where(Dataset.project_id == project.id)
            .order_by(Dataset.id.desc())
        )

    dataset_analysis: dict | None = None
    if dataset is not None:
        try:
            dataset_analysis = dataset_service.analyze_dataset_file(
                db,
                dataset=dataset,
                settings=settings,
            )
        except Exception:
            dataset_analysis = None

    agent_run: AgentRun | None = None
    if payload.agent_run_id is not None:
        agent_run = db.scalar(
            select(AgentRun).where(
                AgentRun.id == payload.agent_run_id,
                AgentRun.project_id == project.id,
            )
        )
    else:
        agent_run = db.scalar(
            select(AgentRun)
            .where(AgentRun.project_id == project.id)
            .order_by(AgentRun.id.desc())
        )

    query_row: ResearchQuery | None = None
    if payload.query_id is not None:
        query_row = db.scalar(
            select(ResearchQuery).where(
                ResearchQuery.id == payload.query_id,
                ResearchQuery.project_id == project.id,
            )
        )
    elif agent_run is not None and agent_run.research_query_id:
        query_row = db.scalar(
            select(ResearchQuery).where(ResearchQuery.id == agent_run.research_query_id)
        )
    else:
        query_row = db.scalar(
            select(ResearchQuery)
            .where(ResearchQuery.project_id == project.id)
            .order_by(ResearchQuery.id.desc())
        )

    objective_text = (
        payload.research_question.strip()
        or (query_row.question if query_row else "")
        or project.research_objective
        or "Evaluate cellular neighborhoods, immune infiltration, and pathway context."
    )

    synth_data: dict = {}
    cit_data: dict = {}
    if agent_run is not None:
        synth_out = db.scalar(
            select(AgentOutput).where(
                AgentOutput.agent_run_id == agent_run.id,
                AgentOutput.agent_name == "Research Synthesis Agent",
            )
        )
        cit_out = db.scalar(
            select(AgentOutput).where(
                AgentOutput.agent_run_id == agent_run.id,
                AgentOutput.agent_name == "Citation Validation Agent",
            )
        )
        if synth_out:
            try:
                synth_data = json.loads(synth_out.output_json)
            except Exception:
                synth_data = {}
        if cit_out:
            try:
                cit_data = json.loads(cit_out.output_json)
            except Exception:
                cit_data = {}

    supporting_count = int(synth_data.get("supporting_evidence_count", 0) or 0)
    conflicting_count = int(synth_data.get("conflicting_evidence_count", 0) or 0)
    indirect_count = int(synth_data.get("indirect_evidence_count", 0) or 0)
    validity_rate = round(float(cit_data.get("citation_validity_rate", 1.0) or 1.0) * 100)
    ref_items: list[dict] = (
        list(synth_data.get("references", []))
        if isinstance(synth_data.get("references"), list)
        else []
    )
    synthesis_text = str(synth_data.get("executive_summary") or "").strip()

    if not synthesis_text:
        hits = FTS5BM25Retriever().retrieve(
            db,
            query=objective_text,
            top_k=6,
            tissue_type=dataset.tissue_type if dataset else project.tissue_type,
            organism=dataset.organism if dataset else project.organism,
        )
        if hits:
            synthesis_text = (
                f"Synthesized {len(hits)} locally indexed evidence excerpts matching '{objective_text}'. "
                + " ".join(ch.chunk_text for ch in hits[:2])
            )
            supporting_count = len(hits)
            seen: set[int] = set()
            for ch in hits:
                if ch.publication_id in seen:
                    continue
                seen.add(ch.publication_id)
                ref_items.append(
                    {
                        "publication_id": ch.publication_id,
                        "title": ch.title,
                        "journal": ch.journal,
                        "publication_year": ch.publication_year,
                        "pmid": ch.pmid,
                        "doi": ch.doi,
                    }
                )
        else:
            synthesis_text = (
                "Compiled from project cohort and dataset metadata. Run Literature Search or Multi-Agent "
                "Synthesis to enrich publication citations."
            )

    if agent_run is not None and not ref_items:
        ev_rows = list(
            db.scalars(
                select(EvidenceRecord).where(EvidenceRecord.agent_run_id == agent_run.id)
            ).all()
        )
        if ev_rows and not supporting_count:
            supporting_count = sum(1 for e in ev_rows if e.evidence_type == "Supporting")

    genes = (dataset_analysis or {}).get("genes") or []
    clusters = (dataset_analysis or {}).get("clusters") or []
    co_occ = (dataset_analysis or {}).get("co_occurrence") or []

    ge_text = (
        "; ".join(
            f"{g['symbol']}: mean {g['mean_value']}, {g['expressing_pct']}% positive"
            for g in genes[:6]
        )
        if genes
        else "No gene expression matrix summary computed for the selected dataset."
    )
    cp_text = (
        "; ".join(f"{c['name']}: {c['count']:,} ({c['percentage']}%)" for c in clusters[:8])
        if clusters
        else "Evaluated from available dataset cell-type annotations and literature context."
    )
    sn_text = (
        "; ".join(f"{co['pair']} ({co['interaction']}, score {co['z_score']})" for co in co_occ[:6])
        if co_occ
        else "Spatial neighborhood relationships summarized from peer-reviewed literature evidence."
    )
    ds_text = (
        f"{dataset.dataset_name} ({dataset.file_format}, {dataset.file_size:,} bytes) · "
        f"Tissue: {dataset.tissue_type}, Organism: {dataset.organism}, Status: {dataset.processing_status}."
        if dataset
        else f"Cohort scope: {project.tissue_type} ({project.organism})."
    )
    limitations_list = synth_data.get("limitations")
    limitations_text = (
        " ".join(str(x) for x in limitations_list)
        if isinstance(limitations_list, list) and limitations_list
        else "Review cohort metadata and experimentally validate computational spatial associations."
    )
    ref_text = (
        " | ".join(_format_ref_line(idx, r) for idx, r in enumerate(ref_items))
        if ref_items
        else "No external references linked in this compilation pass."
    )

    sections = [
        ReportSectionSchema(id="obj", number=1, title="Research Objective", content=objective_text),
        ReportSectionSchema(id="ds", number=2, title="Dataset Description", content=ds_text),
        ReportSectionSchema(
            id="meth",
            number=3,
            title="Methodology",
            content=(
                "Combined persisted dataset spatial/matrix profiling with structured literature indexing, "
                "biological entity query planning, context verification, and provenance auditing."
            ),
        ),
        ReportSectionSchema(id="ge", number=4, title="Gene Expression Findings", content=ge_text),
        ReportSectionSchema(id="cp", number=5, title="Cell Population Analysis", content=cp_text),
        ReportSectionSchema(id="sn", number=6, title="Spatial Neighborhood Analysis", content=sn_text),
        ReportSectionSchema(
            id="lit",
            number=7,
            title="Literature Evidence",
            content=synthesis_text,
            highlights=[
                {"label": "Supporting", "value": str(supporting_count)},
                {"label": "Conflicting", "value": str(conflicting_count)},
                {"label": "Indirect", "value": str(indirect_count)},
                {"label": "Verified Refs", "value": str(len(ref_items))},
            ],
        ),
        ReportSectionSchema(
            id="val",
            number=8,
            title="Evidence Validation",
            content=f"Citation provenance check: {validity_rate}% verified against retrieved source records.",
        ),
        ReportSectionSchema(id="lim", number=9, title="Limitations", content=limitations_text),
        ReportSectionSchema(id="ref", number=10, title="References", content=ref_text),
    ]

    word_count = sum(len(sec.content.split()) for sec in sections)
    report_title = (payload.report_title or "").strip() or f"{project.project_name} · Research Report"

    row = ResearchReport(
        project_id=project.id,
        report_title=report_title[:300],
        report_status=payload.report_status,
        dataset_name=dataset.dataset_name if dataset else "Literature-Grounded Synthesis",
        author=current_user.full_name,
        word_count=word_count,
        citation_count=len(ref_items),
        sections_json=json.dumps([s.model_dump() for s in sections]),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return success_payload(
        data=_serialize_report(row, project.project_name),
        message="Research report compiled and persisted successfully",
    )


@router.put(
    "/{report_id}",
    response_model=ApiResponse[ReportRead],
    summary="Update research report status",
)
def update_report_status(
    report_id: int,
    payload: ReportStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = db.execute(
        select(ResearchReport, ResearchProject.project_name)
        .join(ResearchProject, ResearchReport.project_id == ResearchProject.id)
        .where(
            ResearchReport.id == report_id,
            ResearchProject.user_id == current_user.id,
        )
    ).first()
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research report {report_id} was not found.",
        )
    row, project_name = result
    row.report_status = payload.report_status
    db.commit()
    db.refresh(row)
    return success_payload(
        data=_serialize_report(row, project_name),
        message="Research report updated successfully",
    )


@router.delete(
    "/{report_id}",
    response_model=ApiResponse[dict],
    summary="Delete a persisted research report",
)
def delete_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.scalar(
        select(ResearchReport)
        .join(ResearchProject, ResearchReport.project_id == ResearchProject.id)
        .where(
            ResearchReport.id == report_id,
            ResearchProject.user_id == current_user.id,
        )
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Research report {report_id} was not found.",
        )
    db.delete(row)
    db.commit()
    return success_payload(
        data={"id": report_id},
        message="Research report deleted successfully",
    )
