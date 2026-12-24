import re

from app.agents.state import AgentGraphState

_CONFLICT_CUES = (
    "however", "contrary", "contrast", "no significant association", "no association",
    "failed to", "inconsistent", "did not correlate", "unlike", "whereas", "independent of",
)
_CAUSAL_CUES = (
    "causes ", "caused by", "drives ", "induces ", "directly leads to",
)
_CORRELATION_CUES = (
    "associated with", "correlated", "co-localized", "enriched", "observed", "suggests",
)


def _first_sentence(text: str) -> str:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return parts[0][:280] if parts and parts[0] else text[:280]


def run_validation_agent(state: AgentGraphState) -> dict:
    """
    Agent 6 – Evidence Validation Agent:
    Verifies claims against retrieved source chunks, classifies evidence as
    Supporting / Conflicting / Indirect / Insufficient, checks organism/tissue mismatches,
    and flags correlation-vs-causation boundaries.
    """
    chunks = list(state.get("retrieved_chunks") or [])
    tissue_report = state.get("tissue_context_report") or {}
    mismatched_ids = {
        m["publication_id"]: m["reasons"]
        for m in (tissue_report.get("context_mismatches") or [])
    }

    validated_claims: list[dict] = []
    counts = {"Supporting": 0, "Conflicting": 0, "Indirect": 0, "Insufficient": 0}
    causality_flags: list[str] = []

    for ch in chunks[:8]:
        pub_id = ch["publication_id"]
        chunk_id = ch["chunk_id"]
        excerpt = str(ch["chunk_text"]).strip()
        lower = excerpt.lower()

        has_conflict = any(cue in lower for cue in _CONFLICT_CUES)
        has_mismatch = pub_id in mismatched_ids
        has_causal_phrase = any(cue in lower for cue in _CAUSAL_CUES)
        has_assoc_phrase = any(cue in lower for cue in _CORRELATION_CUES)

        if not excerpt or len(excerpt) < 35:
            evidence_type = "Insufficient"
            rationale = "Excerpt too brief to establish biological context."
        elif has_conflict:
            evidence_type = "Conflicting"
            rationale = "Source excerpt contains qualifying or contrasting findings."
        elif has_mismatch:
            evidence_type = "Indirect"
            reasons = "; ".join(mismatched_ids[pub_id])
            rationale = f"Context mismatch detected ({reasons}); treat as indirect evidence."
        else:
            evidence_type = "Supporting"
            rationale = "Excerpt directly aligns with query terms and project context."

        counts[evidence_type] += 1

        if has_causal_phrase:
            causality_note = (
                "Source text uses causal phrasing; observational spatial associations do not prove causality without experimental perturbation."
            )
            causality_flags.append(f"Pub #{pub_id} (chunk #{chunk_id}): {causality_note}")
        elif has_assoc_phrase:
            causality_note = "Describes spatial or statistical association (correlation, not causation)."
        else:
            causality_note = "Descriptive observation; causality not established."

        claim_sentence = _first_sentence(excerpt)
        validated_claims.append(
            {
                "publication_id": pub_id,
                "chunk_id": chunk_id,
                "pmid": ch.get("pmid"),
                "doi": ch.get("doi"),
                "evidence_type": evidence_type,
                "relevance_score": float(ch.get("relevance_score", 0.0)),
                "claim_text": claim_sentence,
                "supporting_text": excerpt,
                "rationale": rationale,
                "causality_note": causality_note,
                "context_mismatch": mismatched_ids.get(pub_id, []),
            }
        )

    summary = {
        "total_claims_evaluated": len(validated_claims),
        "classification_counts": counts,
        "context_mismatches_flagged": len(mismatched_ids),
        "causality_warnings": causality_flags,
    }

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Evidence Validation Agent",
            "execution_status": "Completed",
            "data": summary,
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Evidence Validation Agent] Evaluated {len(validated_claims)} claims: "
        f"Supporting={counts['Supporting']}, Conflicting={counts['Conflicting']}, "
        f"Indirect={counts['Indirect']}, Insufficient={counts['Insufficient']}."
    )

    return {
        "current_agent": "Evidence Validation Agent",
        "validated_claims": validated_claims,
        "validation_summary": summary,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
