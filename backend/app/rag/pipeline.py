from dataclasses import dataclass, field
import json
import re

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.literature.service import search_and_cache_literature
from app.models.project import ResearchProject
from app.models.rag import ResearchQuery
from app.rag.llm import get_llm_client
from app.rag.retriever import FTS5BM25Retriever, RetrievedChunk

_SEARCH_STOPWORDS = {
    "what", "which", "who", "whom", "whose", "where", "when", "why", "how",
    "does", "do", "did", "is", "are", "was", "were", "can", "could", "would",
    "should", "will", "the", "a", "an", "of", "in", "on", "for", "to", "with",
    "between", "into", "from", "by", "and", "or", "relate", "related", "role",
    "analyze", "characterize", "evaluate", "investigate", "study", "studies",
}


def _build_scientific_search_query(
    research_question: str,
    tissue_type: str,
    organism: str,
    disease_context: str,
    cell_types: list[str] | None,
) -> str:
    """Distill natural-language questions into concise scientific terms for external APIs."""
    tokens = re.findall(r"[A-Za-z0-9_+.-]+", research_question.strip())
    keywords = [
        tok for tok in tokens
        if len(tok) >= 2 and tok.lower() not in _SEARCH_STOPWORDS
    ]
    terms: list[str] = list(dict.fromkeys(keywords[:10]))
    existing_lower = {t.lower() for t in terms}

    for extra in (tissue_type, organism, disease_context, *(cell_types or [])[:3]):
        cleaned = str(extra).strip()
        if cleaned and cleaned.lower() not in existing_lower:
            terms.append(cleaned)
            existing_lower.add(cleaned.lower())

    return " ".join(terms[:14]) or research_question.strip()


@dataclass
class RAGPipelineResult:
    """Structured output from executing the end-to-end RAG query pipeline."""

    query_id: int
    publications: list
    evidence_chunks: list[RetrievedChunk]
    relevance_scores: dict[int, float]
    source_references: list[dict]
    grounded_summary: str
    used_llm: bool
    warnings: list[str] = field(default_factory=list)
    used_cache_fallback: bool = False


def execute_rag_query(
    db: Session,
    *,
    user_id: int,
    project_id: int,
    research_question: str,
    tissue_type: str = "",
    organism: str = "",
    disease_context: str = "",
    cell_types: list[str] | None = None,
    maximum_publications: int = 8,
    fetch_external: bool = True,
    settings: Settings,
    http_client: httpx.Client | None = None,
) -> RAGPipelineResult:
    """
    Execute the end-to-end Scientific RAG pipeline:
    Question -> Query Persist -> Literature Retrieval/Cache -> FTS5 Chunk Indexing ->
    BM25 Evidence Retrieval -> Source-Grounded Context & Summary.
    """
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

    context_meta = {
        "tissue_type": tissue_type or project.tissue_type,
        "organism": organism or project.organism,
        "disease_context": disease_context or project.research_context,
        "cell_types": cell_types or [],
    }

    query_row = ResearchQuery(
        project_id=project.id,
        question=research_question.strip(),
        search_context=json.dumps(context_meta),
    )
    db.add(query_row)
    db.commit()
    db.refresh(query_row)

    combined_search = _build_scientific_search_query(
        research_question,
        tissue_type,
        organism,
        disease_context,
        cell_types,
    )

    publications = []
    warnings: list[str] = []
    used_cache_fallback = False

    if fetch_external:
        outcome = search_and_cache_literature(
            db,
            query=combined_search,
            max_results=maximum_publications,
            settings=settings,
            http_client=http_client,
        )
        publications = outcome.publications
        warnings.extend(outcome.warnings)
        used_cache_fallback = outcome.used_cache_fallback

    retriever = FTS5BM25Retriever()
    pub_ids = [p.id for p in publications] if publications else None
    chunks = retriever.retrieve(
        db,
        query=combined_search,
        top_k=max(4, maximum_publications * 2),
        publication_ids=pub_ids,
        tissue_type=context_meta["tissue_type"],
        organism=context_meta["organism"],
        cell_types=context_meta["cell_types"],
    )

    # If filtering to newly retrieved IDs produced few hits, retry across entire FTS5 cache
    if not chunks and pub_ids is not None:
        chunks = retriever.retrieve(
            db,
            query=research_question,
            top_k=max(4, maximum_publications),
            tissue_type=context_meta["tissue_type"],
            organism=context_meta["organism"],
            cell_types=context_meta["cell_types"],
        )

    relevance_scores: dict[int, float] = {}
    for ch in chunks:
        prev = relevance_scores.get(ch.publication_id, 0.0)
        if ch.relevance_score > prev:
            relevance_scores[ch.publication_id] = ch.relevance_score

    seen_pub_ids: set[int] = set()
    source_references: list[dict] = []
    for ch in chunks:
        if ch.publication_id in seen_pub_ids:
            continue
        seen_pub_ids.add(ch.publication_id)
        source_references.append(
            {
                "publication_id": ch.publication_id,
                "pmid": ch.pmid,
                "doi": ch.doi,
                "title": ch.title,
                "journal": ch.journal,
                "publication_year": ch.publication_year,
                "source": ch.source,
                "source_url": ch.source_url,
                "relevance_score": relevance_scores.get(ch.publication_id, ch.relevance_score),
            }
        )

    if chunks:
        snippet_lines = [
            f"[Pub #{ch.publication_id} | {ch.title}] {ch.chunk_text}"
            for ch in chunks[:5]
        ]
        deterministic_summary = (
            f"Retrieved {len(source_references)} source publications and {len(chunks)} ranked "
            f"evidence excerpts for: '{research_question}'. Top evidence: "
            + " ".join(ch.chunk_text for ch in chunks[:2])
        )
    else:
        snippet_lines = []
        deterministic_summary = (
            f"No indexed evidence chunks matched '{research_question}' in the current retrieval pass."
        )

    llm = get_llm_client(settings)
    llm_res = llm.generate_grounded_summary(
        question=research_question,
        evidence_snippets=snippet_lines,
        fallback_summary=deterministic_summary,
    )
    if llm_res.warning:
        warnings.append(llm_res.warning)

    return RAGPipelineResult(
        query_id=query_row.id,
        publications=publications,
        evidence_chunks=chunks,
        relevance_scores=relevance_scores,
        source_references=source_references,
        grounded_summary=llm_res.text,
        used_llm=llm_res.used_llm,
        warnings=warnings,
        used_cache_fallback=used_cache_fallback,
    )
