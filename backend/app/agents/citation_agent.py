from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.state import AgentGraphState
from app.models.publication import Publication
from app.rag.evaluation import evaluate_claims_and_retrieval


def run_citation_agent(state: AgentGraphState, *, db: Session) -> dict:
    """
    Agent 8 – Citation Validation Agent:
    Audits every reference and claim against actual persisted SQLite Publication records,
    verifies PMID/DOI/source provenance, rejects ungrounded/fabricated citations,
    and outputs a Citation Validation Report.
    """
    summary = dict(state.get("research_summary") or {})
    claims = list(state.get("validated_claims") or [])
    candidate_refs = list(summary.get("references") or [])
    retrieved_pubs = list(state.get("retrieved_publications") or [])
    retrieved_ids = [p["id"] for p in retrieved_pubs]

    # Verify against real SQLite Publication rows
    db_pubs = (
        {
            p.id: p
            for p in db.scalars(
                select(Publication).where(Publication.id.in_(retrieved_ids))
            ).all()
        }
        if retrieved_ids
        else {}
    )

    verified_refs: list[dict] = []
    rejected_refs: list[dict] = []

    for ref in candidate_refs:
        pid = ref.get("publication_id")
        db_row = db_pubs.get(pid)
        if db_row is None:
            rejected_refs.append({"reference": ref, "reason": "Publication not found in retrieved SQLite cache."})
            continue

        has_provenance = bool(db_row.pmid or db_row.doi or db_row.source_url)
        if not has_provenance:
            rejected_refs.append(
                {
                    "reference": ref,
                    "reason": "Missing verifiable PMID, DOI, and source URL provenance.",
                }
            )
            continue

        verified_refs.append(
            {
                **ref,
                "pmid": db_row.pmid,
                "doi": db_row.doi,
                "source_url": db_row.source_url,
                "provenance_verified": True,
            }
        )

    verified_id_set = {r["publication_id"] for r in verified_refs}
    unsupported_claims = [
        c
        for c in claims
        if c.get("publication_id") not in verified_id_set
        or c.get("evidence_type") == "Insufficient"
    ]

    cited_ids = [r["publication_id"] for r in candidate_refs if r.get("publication_id") is not None]
    metrics = evaluate_claims_and_retrieval(
        retrieved_pub_ids=retrieved_ids,
        expected_relevant_ids=None,
        claims=claims,
        cited_pub_ids=cited_ids,
        k=min(5, max(1, len(retrieved_ids))),
    )

    # Replace candidate references in synthesis with strictly verified references
    summary["references"] = verified_refs

    citation_report = {
        "total_candidate_citations": len(candidate_refs),
        "verified_citations_count": len(verified_refs),
        "rejected_citations_count": len(rejected_refs),
        "rejected_citations": rejected_refs,
        "unsupported_claims_detected": len(unsupported_claims),
        "citation_validity_rate": metrics.citation_validity_rate,
        "evidence_coverage": metrics.evidence_coverage,
        "unsupported_claim_rate": metrics.unsupported_claim_rate,
        "status": "Passed" if not rejected_refs and not unsupported_claims else "WarningsFlagged",
    }

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Citation Validation Agent",
            "execution_status": "Completed",
            "data": citation_report,
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Citation Validation Agent] Verified {len(verified_refs)}/{len(candidate_refs)} "
        f"citations (rejected={len(rejected_refs)}, unsupported_claims={len(unsupported_claims)})."
    )

    return {
        "current_agent": "Citation Validation Agent",
        "research_summary": summary,
        "citation_report": citation_report,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
