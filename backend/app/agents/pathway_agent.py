from sqlalchemy.orm import Session

from app.agents.state import AgentGraphState
from app.rag.retriever import FTS5BM25Retriever

_PATHWAY_CATALOG = {
    "TGF-beta signaling": ("tgf-beta", "tgf-b", "tgfb", "transforming growth factor"),
    "IFN-gamma / JAK-STAT": ("ifn-gamma", "ifng", "interferon", "jak-stat", "stat1"),
    "PD-1 / PD-L1 immune checkpoint": ("pd-1", "pd-l1", "pdcd1", "cd274", "checkpoint"),
    "Chemokine / CXCL13-CXCR5 axis": ("cxcl13", "cxcr5", "chemokine", "ccl19", "ccl21"),
    "Extracellular matrix / Collagen remodeling": ("extracellular matrix", "ecm", "collagen", "col1a1", "fibrosis"),
    "Wnt / beta-catenin signaling": ("wnt", "beta-catenin", "ctnnb1"),
    "VEGF / Angiogenesis": ("vegf", "angiogenesis", "vascular"),
    "NF-kB inflammatory pathway": ("nf-kb", "nfkb", "tnf-alpha", "il-6"),
}


def run_pathway_agent(state: AgentGraphState, *, db: Session) -> dict:
    """
    Agent 5 – Pathway Evidence Agent:
    Extracts literature-reported signaling/pathway themes from retrieved chunks and runs
    targeted FTS5 lookups linking each pathway mention directly to source publications.
    Explicitly states no computational pathway enrichment analysis was performed.
    """
    pubs = list(state.get("retrieved_publications") or [])
    pub_ids = [p["id"] for p in pubs]
    chunks = list(state.get("retrieved_chunks") or [])

    retriever = FTS5BM25Retriever()
    pathway_chunks = retriever.retrieve(
        db,
        query="pathway signaling cytokine chemokine extracellular matrix checkpoint",
        top_k=8,
        publication_ids=pub_ids or None,
    )

    serialized_pathway_chunks = [
        {
            "chunk_id": ch.chunk_id,
            "publication_id": ch.publication_id,
            "chunk_index": ch.chunk_index,
            "chunk_text": ch.chunk_text,
            "title": ch.title,
            "pmid": ch.pmid,
            "doi": ch.doi,
            "source_url": ch.source_url,
            "relevance_score": ch.relevance_score,
        }
        for ch in pathway_chunks
    ]
    combined_chunks = {ch["chunk_id"]: ch for ch in [*chunks, *serialized_pathway_chunks]}.values()
    pathway_links: list[dict] = []

    for pathway_name, keywords in _PATHWAY_CATALOG.items():
        supporting_sources: list[dict] = []
        seen_pubs: set[int] = set()
        for ch in combined_chunks:
            txt_lower = str(ch["chunk_text"]).lower()
            matched_kw = [kw for kw in keywords if kw in txt_lower]
            if matched_kw and ch["publication_id"] not in seen_pubs:
                seen_pubs.add(ch["publication_id"])
                supporting_sources.append(
                    {
                        "publication_id": ch["publication_id"],
                        "chunk_id": ch["chunk_id"],
                        "pmid": ch.get("pmid"),
                        "doi": ch.get("doi"),
                        "matched_keywords": matched_kw,
                        "excerpt": ch["chunk_text"],
                    }
                )
        if supporting_sources:
            pathway_links.append(
                {
                    "pathway_name": pathway_name,
                    "source_count": len(supporting_sources),
                    "sources": supporting_sources,
                }
            )

    report = {
        "computational_enrichment_executed": False,
        "status_note": (
            "Pathway observations below are extracted solely from retrieved literature; "
            "computational gene set enrichment was not executed."
        ),
        "identified_pathways": pathway_links,
    }

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Pathway Evidence Agent",
            "execution_status": "Completed",
            "data": report,
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Pathway Evidence Agent] Identified {len(pathway_links)} literature pathway links "
        "(computational enrichment=False)."
    )

    return {
        "current_agent": "Pathway Evidence Agent",
        "pathway_evidence_report": report,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
