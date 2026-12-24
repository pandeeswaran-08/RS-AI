from abc import ABC, abstractmethod
from dataclasses import dataclass
import re

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)

_TOKEN_RE = re.compile(r"[A-Za-z0-9_+]+")
_STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "in", "on", "of", "for",
    "and", "or", "to", "with", "by", "from", "as", "at", "this", "that",
    "what", "which", "how", "does", "do", "can", "between", "into",
}


@dataclass
class RetrievedChunk:
    """Ranked evidence chunk returned by a retriever."""

    chunk_id: int
    publication_id: int
    chunk_index: int
    chunk_text: str
    title: str
    pmid: str | None
    doi: str | None
    authors: str
    journal: str
    publication_year: int | None
    source: str
    source_url: str | None
    tissue_tags: str
    organism_tags: str
    cell_type_tags: str
    relevance_score: float


def build_safe_fts_query(query: str) -> str:
    """
    Convert a natural-language question into a safe SQLite FTS5 MATCH expression.
    Uses OR matching across meaningful keywords so BM25 ranks partial/multi-term hits.
    """
    tokens = _TOKEN_RE.findall(query.lower())
    filtered = [
        tok for tok in dict.fromkeys(tokens)
        if len(tok) >= 2 and tok not in _STOPWORDS
    ]
    if not filtered:
        filtered = [tok for tok in dict.fromkeys(tokens) if tok]
    if not filtered:
        return ""
    # Wrap terms in double quotes to neutralize FTS5 special characters like '+' or '-'
    return " OR ".join(f'"{tok.replace(chr(34), "")}"' for tok in filtered[:14])


def _normalize_bm25(raw_bm25: float) -> float:
    """
    SQLite FTS5 bm25() returns negative scores where more negative = more relevant.
    Convert to a bounded (0, 1] score where higher is better.
    """
    magnitude = abs(float(raw_bm25))
    return round(magnitude / (1.0 + magnitude), 4)


class BaseRetriever(ABC):
    """Abstract retriever interface allowing future semantic/hybrid drop-in."""

    @abstractmethod
    def retrieve(
        self,
        db: Session,
        *,
        query: str,
        top_k: int = 8,
        publication_ids: list[int] | None = None,
        tissue_type: str | None = None,
        organism: str | None = None,
        cell_types: list[str] | None = None,
        strict_metadata_filter: bool = False,
    ) -> list[RetrievedChunk]:
        """Return ranked evidence chunks matching the query and optional metadata filters."""


class FTS5BM25Retriever(BaseRetriever):
    """Lightweight local SQLite FTS5 BM25 retriever (zero GPU, minimal RAM)."""

    def retrieve(
        self,
        db: Session,
        *,
        query: str,
        top_k: int = 8,
        publication_ids: list[int] | None = None,
        tissue_type: str | None = None,
        organism: str | None = None,
        cell_types: list[str] | None = None,
        strict_metadata_filter: bool = False,
    ) -> list[RetrievedChunk]:
        fts_expr = build_safe_fts_query(query)
        if not fts_expr:
            return []

        where_clauses = ["document_chunks_fts MATCH :fts_expr"]
        params: dict[str, object] = {
            "fts_expr": fts_expr,
            "limit": max(1, min(top_k * 3, 60)),
        }

        if publication_ids:
            placeholders = ", ".join(f":pid_{i}" for i in range(len(publication_ids)))
            where_clauses.append(f"p.id IN ({placeholders})")
            for i, pid in enumerate(publication_ids):
                params[f"pid_{i}"] = pid

        sql = f"""
            SELECT
                dc.id AS chunk_id,
                p.id AS publication_id,
                dc.chunk_index,
                dc.chunk_text,
                p.title,
                p.pmid,
                p.doi,
                p.authors,
                p.journal,
                p.publication_year,
                p.source,
                p.source_url,
                p.tissue_tags,
                p.organism_tags,
                p.cell_type_tags,
                bm25(document_chunks_fts, 1.2, 1.0, 0.4, 0.4, 0.4) AS raw_score
            FROM document_chunks_fts
            JOIN document_chunks dc ON dc.id = CAST(document_chunks_fts.chunk_id AS INTEGER)
            JOIN publications p ON p.id = dc.publication_id
            WHERE {' AND '.join(where_clauses)}
            ORDER BY raw_score ASC
            LIMIT :limit
        """

        rows = db.execute(text(sql), params).mappings().all()
        results: list[RetrievedChunk] = []

        query_terms = [
            tok for tok in dict.fromkeys(_TOKEN_RE.findall(query.lower()))
            if len(tok) >= 2 and tok not in _STOPWORDS
        ]
        tissue_filter = tissue_type.lower().strip() if tissue_type else ""
        org_filter = organism.lower().strip() if organism else ""
        cell_filters = [c.lower().strip() for c in (cell_types or []) if c.strip()]

        for row in rows:
            score = max(0.05, _normalize_bm25(row["raw_score"]))
            haystack = (
                f"{row['title']} {row['chunk_text']} "
                f"{row['tissue_tags']} {row['organism_tags']} {row['cell_type_tags']}"
            ).lower()

            if query_terms:
                matched_terms = sum(1 for tok in query_terms if tok in haystack)
                coverage = matched_terms / len(query_terms)
                score = min(1.0, round(score + coverage * 0.22, 4))

            tissue_match = (
                not tissue_filter
                or any(t in haystack for t in tissue_filter.split() if len(t) >= 3)
            )
            org_match = (
                not org_filter
                or any(o in haystack for o in org_filter.split() if len(o) >= 3)
            )
            cell_match = (
                not cell_filters
                or any(cf in haystack for cf in cell_filters)
            )

            if strict_metadata_filter and not (tissue_match and org_match and cell_match):
                continue

            if tissue_filter and tissue_match:
                score = min(1.0, round(score + 0.08, 4))
            if org_filter and org_match:
                score = min(1.0, round(score + 0.06, 4))
            if cell_filters and cell_match:
                score = min(1.0, round(score + 0.08, 4))

            results.append(
                RetrievedChunk(
                    chunk_id=int(row["chunk_id"]),
                    publication_id=int(row["publication_id"]),
                    chunk_index=int(row["chunk_index"]),
                    chunk_text=str(row["chunk_text"]),
                    title=str(row["title"]),
                    pmid=row["pmid"],
                    doi=row["doi"],
                    authors=str(row["authors"]),
                    journal=str(row["journal"]),
                    publication_year=row["publication_year"],
                    source=str(row["source"]),
                    source_url=row["source_url"],
                    tissue_tags=str(row["tissue_tags"]),
                    organism_tags=str(row["organism_tags"]),
                    cell_type_tags=str(row["cell_type_tags"]),
                    relevance_score=score,
                )
            )

        results.sort(key=lambda item: item.relevance_score, reverse=True)

        diversified: list[RetrievedChunk] = []
        overflow: list[RetrievedChunk] = []
        per_pub_count: dict[int, int] = {}
        for item in results:
            cnt = per_pub_count.get(item.publication_id, 0)
            if cnt < 2:
                per_pub_count[item.publication_id] = cnt + 1
                diversified.append(item)
            else:
                overflow.append(item)

        return (diversified + overflow)[:top_k]


class OptionalSemanticAdapter:
    """
    Lazy semantic embedding adapter for optional Sentence Transformers integration.
    Does not load or download any model unless ENABLE_SEMANTIC_EMBEDDINGS=True.
    """

    def __init__(self, settings: Settings) -> None:
        self.enabled = settings.ENABLE_SEMANTIC_EMBEDDINGS
        self.model_name = settings.EMBEDDING_MODEL_NAME
        self._model = None

    def is_available(self) -> bool:
        if not self.enabled:
            return False
        if self._model is not None:
            return True
        try:
            from sentence_transformers import SentenceTransformer  # type: ignore

            self._model = SentenceTransformer(self.model_name, device="cpu")
            return True
        except Exception as exc:
            logger.info("Optional semantic embeddings unavailable (%s); continuing with BM25.", exc)
            return False

    def encode_batch(self, texts: list[str]) -> list[list[float]]:
        """Encode small batches on CPU only when explicitly enabled and installed."""
        if not texts or not self.is_available() or self._model is None:
            return []
        vectors = self._model.encode(texts, batch_size=8, show_progress_bar=False)
        return [vec.tolist() for vec in vectors]
