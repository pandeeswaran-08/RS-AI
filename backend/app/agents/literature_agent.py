import httpx
from sqlalchemy.orm import Session

from app.agents.state import AgentGraphState
from app.core.config import Settings
from app.literature.service import search_and_cache_literature
from app.rag.retriever import FTS5BM25Retriever


def run_literature_agent(
    state: AgentGraphState,
    *,
    db: Session,
    settings: Settings,
    http_client: httpx.Client | None = None,
) -> dict:
    """
    Agent 2 – Literature Retrieval Agent:
    Queries PubMed and Europe PMC, deduplicates, caches in SQLite, indexes FTS5 chunks,
    and returns ranked BM25 publications & chunks.
    """
    plan = state.get("search_plan") or {}
    primary_query = str(plan.get("primary_query") or state.get("research_question", ""))
    max_pubs = int(state.get("max_publications") or settings.RAG_DEFAULT_MAX_PUBLICATIONS)

    outcome = search_and_cache_literature(
        db,
        query=primary_query,
        max_results=max_pubs,
        settings=settings,
        http_client=http_client,
    )

    # If primary search yielded nothing and fallback query exists, try once more
    if not outcome.publications and plan.get("fallback_queries"):
        fb_outcome = search_and_cache_literature(
            db,
            query=str(plan["fallback_queries"][0]),
            max_results=max_pubs,
            settings=settings,
            http_client=http_client,
        )
        if fb_outcome.publications:
            outcome = fb_outcome

    pub_ids = [p.id for p in outcome.publications]
    retriever = FTS5BM25Retriever()
    chunks = retriever.retrieve(
        db,
        query=primary_query,
        top_k=max(6, max_pubs * 2),
        publication_ids=pub_ids or None,
        tissue_type=str(plan.get("tissue_type") or ""),
        organism=str(plan.get("organism") or ""),
        cell_types=list(plan.get("cell_types") or []),
    )

    # Fallback broader BM25 match across newly fetched publications using original question
    if not chunks and pub_ids:
        chunks = retriever.retrieve(
            db,
            query=str(plan.get("original_question") or primary_query),
            top_k=max(6, max_pubs),
            publication_ids=pub_ids,
        )

    score_by_pub: dict[int, float] = {}
    for ch in chunks:
        if ch.relevance_score > score_by_pub.get(ch.publication_id, 0.0):
            score_by_pub[ch.publication_id] = ch.relevance_score

    serialized_pubs = [
        {
            "id": p.id,
            "pmid": p.pmid,
            "doi": p.doi,
            "title": p.title,
            "authors": p.authors,
            "journal": p.journal,
            "publication_year": p.publication_year,
            "publication_date": p.publication_date,
            "source": p.source,
            "source_url": p.source_url,
            "tissue_tags": p.tissue_tags,
            "organism_tags": p.organism_tags,
            "cell_type_tags": p.cell_type_tags,
            "is_open_access": p.is_open_access,
            "relevance_score": score_by_pub.get(p.id, 0.0),
        }
        for p in outcome.publications
    ]
    serialized_pubs.sort(key=lambda item: item["relevance_score"], reverse=True)

    serialized_chunks = [
        {
            "chunk_id": ch.chunk_id,
            "publication_id": ch.publication_id,
            "chunk_index": ch.chunk_index,
            "chunk_text": ch.chunk_text,
            "title": ch.title,
            "pmid": ch.pmid,
            "doi": ch.doi,
            "source_url": ch.source_url,
            "tissue_tags": ch.tissue_tags,
            "organism_tags": ch.organism_tags,
            "cell_type_tags": ch.cell_type_tags,
            "relevance_score": ch.relevance_score,
        }
        for ch in chunks
    ]

    warnings = list(state.get("warnings") or [])
    warnings.extend(outcome.warnings)

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Literature Retrieval Agent",
            "execution_status": "Completed",
            "data": {
                "source_counts": outcome.source_counts,
                "retrieved_count": len(serialized_pubs),
                "indexed_chunks_matched": len(serialized_chunks),
                "used_cache_fallback": outcome.used_cache_fallback,
                "warnings": outcome.warnings,
            },
        }
    )

    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Literature Retrieval Agent] Retrieved {len(serialized_pubs)} publications "
        f"({len(serialized_chunks)} BM25 chunks matched; cache_fallback={outcome.used_cache_fallback})."
    )

    return {
        "current_agent": "Literature Retrieval Agent",
        "retrieved_publications": serialized_pubs,
        "retrieved_chunks": serialized_chunks,
        "used_cache_fallback": outcome.used_cache_fallback,
        "warnings": warnings,
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
