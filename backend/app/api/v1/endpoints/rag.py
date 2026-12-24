from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.user import User
from app.rag.pipeline import execute_rag_query
from app.schemas.common import ApiResponse
from app.schemas.rag import EvidenceChunkRead, PublicationRead, RAGQueryData, RAGQueryRequest
from app.utils.response import success_payload

router = APIRouter(prefix="/rag", tags=["RAG Retrieval"])


@router.post(
    "/query",
    response_model=ApiResponse[RAGQueryData],
    summary="Execute scientific RAG retrieval and evidence construction",
)
def run_rag_query(
    payload: RAGQueryRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
):
    """Run literature retrieval, chunking, FTS5 BM25 ranking, and source-grounded synthesis."""
    result = execute_rag_query(
        db,
        user_id=current_user.id,
        project_id=payload.project_id,
        research_question=payload.research_question,
        tissue_type=payload.tissue_type,
        organism=payload.organism,
        disease_context=payload.disease_context,
        cell_types=payload.cell_types,
        maximum_publications=payload.maximum_publications,
        fetch_external=payload.fetch_external,
        settings=settings,
    )
    data = RAGQueryData(
        query_id=result.query_id,
        retrieved_publications=[
            PublicationRead.model_validate(p) for p in result.publications
        ],
        evidence_chunks=[
            EvidenceChunkRead(
                chunk_id=ch.chunk_id,
                publication_id=ch.publication_id,
                chunk_index=ch.chunk_index,
                chunk_text=ch.chunk_text,
                title=ch.title,
                pmid=ch.pmid,
                doi=ch.doi,
                source_url=ch.source_url,
                relevance_score=ch.relevance_score,
            )
            for ch in result.evidence_chunks
        ],
        relevance_scores=result.relevance_scores,
        source_references=result.source_references,
        grounded_summary=result.grounded_summary,
        used_llm=result.used_llm,
        used_cache_fallback=result.used_cache_fallback,
        warnings=result.warnings,
    )
    return success_payload(data=data, message="RAG query executed successfully")
