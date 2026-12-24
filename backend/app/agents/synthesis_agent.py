from app.agents.state import AgentGraphState
from app.core.config import Settings
from app.rag.llm import get_llm_client


def run_synthesis_agent(state: AgentGraphState, *, settings: Settings) -> dict:
    """
    Agent 7 – Research Synthesis Agent:
    Combines outputs across all upstream agents into a source-grounded summary
    with supporting/conflicting evidence, limitations, uncertainty, and references.
    """
    question = str(state.get("research_question", ""))
    pubs = list(state.get("retrieved_publications") or [])
    claims = list(state.get("validated_claims") or [])
    tissue_report = state.get("tissue_context_report") or {}
    spatial_report = state.get("spatial_evidence_report") or {}
    pathway_report = state.get("pathway_evidence_report") or {}
    used_cache = bool(state.get("used_cache_fallback", False))

    supporting = [c for c in claims if c["evidence_type"] == "Supporting"]
    conflicting = [c for c in claims if c["evidence_type"] == "Conflicting"]
    indirect = [c for c in claims if c["evidence_type"] == "Indirect"]

    limitations: list[str] = []
    if not pubs:
        limitations.append("No matching peer-reviewed publications were retrieved for this query.")
    if used_cache:
        limitations.append("External literature APIs were unavailable; results reflect cached local records only.")
    if not spatial_report.get("computational_spatial_analysis_available", False):
        limitations.append("Computational spatial analysis has not been executed on an attached dataset.")
    if not pathway_report.get("computational_enrichment_executed", False):
        limitations.append("Pathway themes come from literature text only; no statistical pathway enrichment was run.")
    limitations.extend(tissue_report.get("missing_context") or [])

    uncertainty_notes = [
        "Retrieved literature associations reflect published cohorts and may not establish causal mechanisms.",
    ]
    if conflicting:
        uncertainty_notes.append(
            f"{len(conflicting)} excerpt(s) contained contrasting or conditional evidence."
        )
    if indirect:
        uncertainty_notes.append(
            f"{len(indirect)} excerpt(s) had tissue or organism mismatches relative to project metadata."
        )

    if supporting:
        evidence_text = " ".join(
            f"[Pub #{c['publication_id']}] {c['claim_text']}" for c in supporting[:3]
        )
        fallback_summary = (
            f"Literature synthesis for '{question}' across {len(pubs)} retrieved publication(s): "
            f"{evidence_text}"
        )
    elif pubs:
        fallback_summary = (
            f"Retrieved {len(pubs)} publication(s) for '{question}', but direct supporting excerpts "
            "matching all project context constraints were limited."
        )
    else:
        fallback_summary = (
            f"No source publications were retrieved for '{question}'. Check external connectivity "
            "or broaden biological terms."
        )

    snippets = [
        f"[Pub #{c['publication_id']}] {c['supporting_text']}" for c in claims[:5]
    ]
    llm_res = get_llm_client(settings).generate_grounded_summary(
        question=question,
        evidence_snippets=snippets,
        fallback_summary=fallback_summary,
    )

    warnings = list(state.get("warnings") or [])
    if llm_res.warning:
        warnings.append(llm_res.warning)

    references = [
        {
            "publication_id": p["id"],
            "pmid": p.get("pmid"),
            "doi": p.get("doi"),
            "title": p["title"],
            "journal": p.get("journal", ""),
            "publication_year": p.get("publication_year"),
            "source": p.get("source", ""),
            "source_url": p.get("source_url"),
        }
        for p in pubs
    ]

    summary_payload = {
        "research_question": question,
        "executive_summary": llm_res.text,
        "generation_mode": llm_res.provider,
        "supporting_evidence_count": len(supporting),
        "conflicting_evidence_count": len(conflicting),
        "indirect_evidence_count": len(indirect),
        "limitations": list(dict.fromkeys(limitations)),
        "uncertainty": uncertainty_notes,
        "references": references,
    }

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Research Synthesis Agent",
            "execution_status": "Completed",
            "data": summary_payload,
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Research Synthesis Agent] Synthesized report ({llm_res.provider}) with "
        f"{len(references)} candidate references."
    )

    return {
        "current_agent": "Research Synthesis Agent",
        "research_summary": summary_payload,
        "warnings": warnings,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
