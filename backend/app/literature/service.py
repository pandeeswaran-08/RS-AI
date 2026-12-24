from concurrent.futures import ThreadPoolExecutor
import time

import httpx
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.logging import get_logger
from app.literature.europepmc import EuropePMCClientError, search_europepmc
from app.literature.models import (
    LiteratureSearchOutcome,
    RetrievedPaper,
    normalize_doi,
    normalize_title,
)
from app.literature.pubmed import PubMedClientError, search_pubmed
from app.models.publication import DocumentChunk, Publication
from app.rag.chunker import chunk_text
from app.rag.indexer import index_publication_in_fts

logger = get_logger(__name__)

_TISSUE_TERMS = (
    "lung", "adenocarcinoma", "brain", "cortex", "pancreas", "pancreatic",
    "breast", "liver", "hepatic", "colon", "colorectal", "tumor", "stroma",
    "lymphoid", "skin", "melanoma", "kidney", "renal", "heart", "cardiac",
)
_ORGANISM_TERMS = (
    "human", "homo sapiens", "mouse", "mice", "murine", "mus musculus", "rat",
)
_CELL_TERMS = (
    "t cell", "cd8+", "cd4+", "b cell", "macrophage", "fibroblast", "caf",
    "epithelial", "endothelial", "neuron", "myeloid", "nk cell", "dendritic",
)

# Short-lived in-memory query cache to avoid repeated external NCBI/EuropePMC hits
_QUERY_CACHE_TTL_SEC = 300.0
_QUERY_CACHE_MAX = 64
_RECENT_QUERY_CACHE: dict[tuple, tuple[float, list[int], dict[str, int]]] = {}


def _extract_tags_from_text(text: str, vocab: tuple[str, ...]) -> str:
    lowered = text.lower()
    matched = [term for term in vocab if term in lowered]
    return ", ".join(dict.fromkeys(matched))


def deduplicate_papers(papers: list[RetrievedPaper]) -> list[RetrievedPaper]:
    """
    Deduplicate retrieved publications by PMID, DOI, and normalized title.
    Merges missing abstracts, DOIs, or open-access flags across duplicates.
    """
    unique: list[RetrievedPaper] = []
    by_pmid: dict[str, RetrievedPaper] = {}
    by_doi: dict[str, RetrievedPaper] = {}
    by_title: dict[str, RetrievedPaper] = {}

    for paper in papers:
        norm_t = normalize_title(paper.title)
        norm_d = normalize_doi(paper.doi)
        pmid = paper.pmid.strip() if paper.pmid else None

        match = (
            (pmid and by_pmid.get(pmid))
            or (norm_d and by_doi.get(norm_d))
            or (norm_t and by_title.get(norm_t))
        )

        if match is not None:
            # Prefer richer abstract & metadata without inventing fields
            if len(paper.abstract) > len(match.abstract):
                match.abstract = paper.abstract
            if not match.doi and norm_d:
                match.doi = norm_d
            if not match.pmid and pmid:
                match.pmid = pmid
            if not match.source_url and paper.source_url:
                match.source_url = paper.source_url
            if paper.is_open_access:
                match.is_open_access = True
            if paper.source not in match.source:
                match.source = f"{match.source}, {paper.source}"
            continue

        paper.doi = norm_d
        paper.pmid = pmid
        unique.append(paper)
        if pmid:
            by_pmid[pmid] = paper
        if norm_d:
            by_doi[norm_d] = paper
        if norm_t:
            by_title[norm_t] = paper

    return unique


def cache_publications_and_index(
    db: Session,
    papers: list[RetrievedPaper],
    *,
    chunk_size: int = 650,
    chunk_overlap: int = 100,
) -> list[Publication]:
    """
    Persist deduplicated publications, create chunks, and update SQLite FTS5 index
    in one batched database transaction to keep SSD I/O fast.
    """
    persisted: list[Publication] = []
    needs_indexing: list[Publication] = []

    for paper in papers:
        norm_t = normalize_title(paper.title)
        norm_d = normalize_doi(paper.doi)
        pmid = paper.pmid

        conditions = []
        if pmid:
            conditions.append(Publication.pmid == pmid)
        if norm_d:
            conditions.append(Publication.doi == norm_d)
        if norm_t:
            conditions.append(Publication.normalized_title == norm_t)

        existing = (
            db.scalar(select(Publication).where(or_(*conditions))) if conditions else None
        )

        combined_text = f"{paper.title} {paper.abstract}"
        tissue_tags = _extract_tags_from_text(combined_text, _TISSUE_TERMS)
        organism_tags = _extract_tags_from_text(combined_text, _ORGANISM_TERMS)
        cell_tags = _extract_tags_from_text(combined_text, _CELL_TERMS)

        if existing is not None:
            if len(paper.abstract) > len(existing.abstract):
                existing.abstract = paper.abstract
            if not existing.pmid and pmid:
                existing.pmid = pmid
            if not existing.doi and norm_d:
                existing.doi = norm_d
            if paper.is_open_access and not existing.is_open_access:
                existing.is_open_access = True
            if tissue_tags and not existing.tissue_tags:
                existing.tissue_tags = tissue_tags
            if organism_tags and not existing.organism_tags:
                existing.organism_tags = organism_tags
            if cell_tags and not existing.cell_type_tags:
                existing.cell_type_tags = cell_tags

            db.add(existing)
            has_chunks = db.scalar(
                select(func.count(DocumentChunk.id)).where(
                    DocumentChunk.publication_id == existing.id
                )
            )
            if not has_chunks:
                needs_indexing.append(existing)
            persisted.append(existing)
            continue

        pub = Publication(
            pmid=pmid,
            doi=norm_d,
            title=paper.title[:500],
            normalized_title=norm_t[:500],
            authors=paper.authors,
            abstract=paper.abstract,
            journal=paper.journal[:255],
            publication_year=paper.publication_year,
            publication_date=paper.publication_date[:32],
            source=paper.source[:64],
            source_url=paper.source_url[:500] if paper.source_url else None,
            tissue_tags=tissue_tags[:255],
            organism_tags=organism_tags[:255],
            cell_type_tags=cell_tags[:255],
            is_open_access=paper.is_open_access,
        )
        db.add(pub)
        needs_indexing.append(pub)
        persisted.append(pub)

    db.flush()

    chunks_by_pub: list[tuple[Publication, list[DocumentChunk]]] = []
    for pub in needs_indexing:
        full_text = pub.abstract.strip() or pub.title.strip()
        pieces = chunk_text(full_text, chunk_size=chunk_size, overlap=chunk_overlap)
        chunk_models: list[DocumentChunk] = []
        for idx, text_segment in enumerate(pieces):
            chunk = DocumentChunk(
                publication_id=pub.id,
                chunk_index=idx,
                chunk_text=text_segment,
                token_or_character_count=len(text_segment),
            )
            db.add(chunk)
            chunk_models.append(chunk)
        chunks_by_pub.append((pub, chunk_models))

    db.flush()
    for pub, chunk_models in chunks_by_pub:
        index_publication_in_fts(db, publication=pub, chunks=chunk_models, commit=False)

    db.commit()
    for pub in persisted:
        db.refresh(pub)

    return persisted


def _create_chunks_and_index(
    db: Session,
    pub: Publication,
    *,
    chunk_size: int,
    chunk_overlap: int,
) -> None:
    """Split publication title + abstract into chunks and index them in FTS5."""
    full_text = pub.abstract.strip() or pub.title.strip()
    pieces = chunk_text(full_text, chunk_size=chunk_size, overlap=chunk_overlap)
    chunk_models: list[DocumentChunk] = []

    for idx, text_segment in enumerate(pieces):
        chunk = DocumentChunk(
            publication_id=pub.id,
            chunk_index=idx,
            chunk_text=text_segment,
            token_or_character_count=len(text_segment),
        )
        db.add(chunk)
        chunk_models.append(chunk)

    db.flush()
    index_publication_in_fts(db, publication=pub, chunks=chunk_models, commit=True)


def search_and_cache_literature(
    db: Session,
    *,
    query: str,
    max_results: int = 8,
    sources: list[str] | None = None,
    settings: Settings,
    http_client: httpx.Client | None = None,
) -> LiteratureSearchOutcome:
    """
    Search PubMed and Europe PMC concurrently, deduplicate, cache in SQLite, and index in FTS5.
    Uses a short-lived TTL cache outside test mode and falls back cleanly to SQLite on failure.
    """
    chosen = {s.lower() for s in (sources or ["pubmed", "europepmc"])}
    norm_q = " ".join(query.lower().split())
    use_ttl_cache = settings.ENVIRONMENT != "test" and http_client is None
    cache_key = (tuple(sorted(chosen)), norm_q, max_results)

    if use_ttl_cache and cache_key in _RECENT_QUERY_CACHE:
        ts, cached_ids, cached_counts = _RECENT_QUERY_CACHE[cache_key]
        if (time.monotonic() - ts) <= _QUERY_CACHE_TTL_SEC and cached_ids:
            cached_rows = list(
                db.scalars(select(Publication).where(Publication.id.in_(cached_ids))).all()
            )
            by_id = {p.id: p for p in cached_rows}
            ordered = [by_id[pid] for pid in cached_ids if pid in by_id]
            if len(ordered) == len(cached_ids):
                return LiteratureSearchOutcome(
                    publications=ordered,
                    source_counts=dict(cached_counts),
                    warnings=[],
                    used_cache_fallback=False,
                )

    collected: list[RetrievedPaper] = []
    warnings: list[str] = []
    counts: dict[str, int] = {}

    def _run_pubmed() -> list[RetrievedPaper]:
        return search_pubmed(
            query,
            max_results=max_results,
            timeout=settings.EXTERNAL_API_TIMEOUT_SEC,
            email=settings.NCBI_EMAIL,
            api_key=settings.NCBI_API_KEY,
            client=http_client,
        )

    def _run_epmc() -> list[RetrievedPaper]:
        return search_europepmc(
            query,
            max_results=max_results,
            timeout=settings.EXTERNAL_API_TIMEOUT_SEC,
            client=http_client,
        )

    run_pm = "pubmed" in chosen
    run_epmc = "europepmc" in chosen

    if run_pm and run_epmc and http_client is None:
        with ThreadPoolExecutor(max_workers=2) as pool:
            pm_future = pool.submit(_run_pubmed)
            ep_future = pool.submit(_run_epmc)
            try:
                pm_papers = pm_future.result()
                counts["pubmed"] = len(pm_papers)
                collected.extend(pm_papers)
            except PubMedClientError as exc:
                logger.warning("PubMed search failed: %s", exc)
                warnings.append(str(exc))
            try:
                epmc_papers = ep_future.result()
                counts["europepmc"] = len(epmc_papers)
                collected.extend(epmc_papers)
            except EuropePMCClientError as exc:
                logger.warning("Europe PMC search failed: %s", exc)
                warnings.append(str(exc))
    else:
        if run_pm:
            try:
                pm_papers = _run_pubmed()
                counts["pubmed"] = len(pm_papers)
                collected.extend(pm_papers)
            except PubMedClientError as exc:
                logger.warning("PubMed search failed: %s", exc)
                warnings.append(str(exc))
        if run_epmc:
            try:
                epmc_papers = _run_epmc()
                counts["europepmc"] = len(epmc_papers)
                collected.extend(epmc_papers)
            except EuropePMCClientError as exc:
                logger.warning("Europe PMC search failed: %s", exc)
                warnings.append(str(exc))

    if collected:
        deduped = deduplicate_papers(collected)
        persisted = cache_publications_and_index(
            db,
            deduped[: max_results * 2],
            chunk_size=settings.RAG_CHUNK_SIZE,
            chunk_overlap=settings.RAG_CHUNK_OVERLAP,
        )
        if use_ttl_cache and persisted:
            if len(_RECENT_QUERY_CACHE) >= _QUERY_CACHE_MAX:
                oldest_key = min(_RECENT_QUERY_CACHE, key=lambda k: _RECENT_QUERY_CACHE[k][0])
                _RECENT_QUERY_CACHE.pop(oldest_key, None)
            _RECENT_QUERY_CACHE[cache_key] = (
                time.monotonic(),
                [p.id for p in persisted],
                dict(counts),
            )
        return LiteratureSearchOutcome(
            publications=persisted,
            source_counts=counts,
            warnings=warnings,
            used_cache_fallback=False,
        )

    # If external sources failed or returned nothing, search local cached SQLite records
    terms = [t.strip() for t in query.split() if len(t.strip()) >= 3][:5]
    if terms:
        like_clauses = [
            or_(
                Publication.title.ilike(f"%{t}%"),
                Publication.abstract.ilike(f"%{t}%"),
            )
            for t in terms
        ]
        cached = list(
            db.scalars(
                select(Publication)
                .where(or_(*like_clauses))
                .order_by(Publication.id.desc())
                .limit(max_results)
            ).all()
        )
    else:
        cached = []

    if warnings and cached:
        warnings.append("External literature APIs failed; returning previously cached local records.")

    return LiteratureSearchOutcome(
        publications=cached,
        source_counts=counts,
        warnings=warnings,
        used_cache_fallback=bool(warnings),
    )


def list_cached_publications(
    db: Session,
    *,
    search: str | None = None,
    source: str | None = None,
    open_access_only: bool = False,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[Publication], int, int]:
    """List cached publications from SQLite with optional source/open-access filters."""
    conditions = []
    if search:
        term = f"%{search.strip()}%"
        conditions.append(
            or_(
                Publication.title.ilike(term),
                Publication.abstract.ilike(term),
                Publication.authors.ilike(term),
                Publication.journal.ilike(term),
                Publication.pmid.ilike(term),
                Publication.doi.ilike(term),
            )
        )
    if source and source.lower() != "all":
        conditions.append(Publication.source.ilike(f"%{source.strip()}%"))
    if open_access_only:
        conditions.append(Publication.is_open_access.is_(True))

    total = int(db.scalar(select(func.count(Publication.id)).where(*conditions)) or 0)
    oa_count = int(
        db.scalar(
            select(func.count(Publication.id)).where(
                *conditions, Publication.is_open_access.is_(True)
            )
        )
        or 0
    )
    items = list(
        db.scalars(
            select(Publication)
            .where(*conditions)
            .order_by(Publication.id.desc())
            .offset(skip)
            .limit(limit)
        ).all()
    )
    return items, total, oa_count


def get_publication_by_id(db: Session, *, publication_id: int) -> Publication | None:
    """Fetch a single cached publication by ID."""
    return db.scalar(select(Publication).where(Publication.id == publication_id))
