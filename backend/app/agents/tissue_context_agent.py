from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.state import AgentGraphState
from app.core.config import Settings, get_settings
from app.models.dataset import Dataset
from app.models.project import ResearchProject
from app.services import dataset_service


def run_tissue_context_agent(
    state: AgentGraphState,
    *,
    db: Session,
    settings: Settings | None = None,
) -> dict:
    """
    Agent 3 – Tissue & Cell Context Agent:
    Reads real SQLite project & dataset metadata, compares tissue/organism/cell context
    with retrieved publications, and flags missing or incompatible metadata.
    Never invents cell labels or tissue annotations.
    """
    project_id = int(state["project_id"])
    dataset_id = state.get("dataset_id")
    plan = state.get("search_plan") or {}
    pubs = list(state.get("retrieved_publications") or [])

    project = db.scalar(select(ResearchProject).where(ResearchProject.id == project_id))
    dataset = (
        db.scalar(
            select(Dataset).where(
                Dataset.id == dataset_id,
                Dataset.project_id == project_id,
            )
        )
        if dataset_id is not None
        else None
    )

    dataset_tissue = dataset.tissue_type if dataset else (project.tissue_type if project else "")
    dataset_organism = dataset.organism if dataset else (project.organism if project else "")
    query_cells = list(plan.get("cell_types") or [])

    file_inspection: dict | None = None
    observed_file_cells: list[str] = []
    if dataset is not None:
        cfg = settings or get_settings()
        available, preview = dataset_service.read_dataset_preview(
            dataset,
            settings=cfg,
            max_rows=50,
        )
        if available:
            observed_file_cells = [str(c) for c in (preview.get("detected_cell_types") or [])]
            query_cells = list(dict.fromkeys([*query_cells, *observed_file_cells]))
            file_inspection = {
                "file_read_from_disk": True,
                "header_verified": bool(preview.get("header_verified")),
                "summary_note": preview.get("summary_note"),
                "columns": list(preview.get("columns") or [])[:20],
                "total_rows": preview.get("total_rows"),
                "dimensions": preview.get("dimensions"),
                "image_info": preview.get("image_info"),
                "detected_cell_types": observed_file_cells,
            }
        else:
            file_inspection = {
                "file_read_from_disk": False,
                "summary_note": preview.get("summary_note"),
            }

    missing_context: list[str] = []
    if dataset_id is None:
        missing_context.append("No dataset attached to this agent run; using project-level metadata only.")
    elif dataset is None:
        missing_context.append(f"Requested dataset ID {dataset_id} was not found under project {project_id}.")
    if not dataset_tissue:
        missing_context.append("Tissue type metadata is missing.")
    if not dataset_organism:
        missing_context.append("Organism metadata is missing.")
    if not query_cells:
        missing_context.append("No explicit cell-type annotations specified in dataset or query context.")

    mismatches: list[dict] = []
    aligned_pub_ids: list[int] = []
    target_org_tokens = [t for t in dataset_organism.lower().split() if len(t) >= 3]
    target_tissue_tokens = [t for t in dataset_tissue.lower().split() if len(t) >= 3]

    for pub in pubs:
        pub_org = str(pub.get("organism_tags") or "").lower()
        pub_tissue = str(pub.get("tissue_tags") or "").lower()

        org_compatible = (
            not pub_org
            or not target_org_tokens
            or any(tok in pub_org for tok in target_org_tokens)
            or ("human" in pub_org and "sapiens" in dataset_organism.lower())
            or ("mouse" in pub_org and "musculus" in dataset_organism.lower())
        )
        tissue_compatible = (
            not pub_tissue
            or not target_tissue_tokens
            or any(tok in pub_tissue for tok in target_tissue_tokens)
        )

        if org_compatible and tissue_compatible:
            aligned_pub_ids.append(pub["id"])
        else:
            reasons = []
            if not org_compatible:
                reasons.append(f"organism mismatch (expected '{dataset_organism}', paper tags '{pub_org}')")
            if not tissue_compatible:
                reasons.append(f"tissue mismatch (expected '{dataset_tissue}', paper tags '{pub_tissue}')")
            mismatches.append(
                {
                    "publication_id": pub["id"],
                    "title": pub["title"],
                    "reasons": reasons,
                }
            )

    report = {
        "dataset_attached": dataset is not None,
        "dataset_name": dataset.dataset_name if dataset else None,
        "dataset_tissue_type": dataset_tissue,
        "dataset_organism": dataset_organism,
        "dataset_file_inspection": file_inspection,
        "cell_type_annotations_available": bool(query_cells),
        "annotated_cell_types": query_cells,
        "aligned_publication_ids": aligned_pub_ids,
        "context_mismatches": mismatches,
        "missing_context": missing_context,
    }

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Tissue & Cell Context Agent",
            "execution_status": "Completed",
            "data": report,
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Tissue & Cell Context Agent] Aligned {len(aligned_pub_ids)}/{len(pubs)} publications; "
        f"{len(mismatches)} mismatches flagged."
    )

    return {
        "current_agent": "Tissue & Cell Context Agent",
        "tissue_context_report": report,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
