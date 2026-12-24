from dataclasses import dataclass, field
import html
import re

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")


def clean_scientific_text(raw: str | None) -> str:
    """Strip XML/HTML markup, unescape entities, and normalize whitespace."""
    if not raw:
        return ""
    unescaped = html.unescape(raw)
    stripped = _HTML_TAG_RE.sub(" ", unescaped)
    return _WHITESPACE_RE.sub(" ", stripped).strip()


def normalize_title(title: str | None) -> str:
    """Normalize a paper title for duplicate detection across PubMed & Europe PMC."""
    cleaned = clean_scientific_text(title).lower()
    return _NON_ALNUM_RE.sub(" ", cleaned).strip()


def normalize_doi(doi: str | None) -> str | None:
    """Normalize DOI string consistently (lowercase without URL prefix)."""
    if not doi:
        return None
    val = doi.strip().lower()
    for prefix in ("https://doi.org/", "http://doi.org/", "doi:"):
        if val.startswith(prefix):
            val = val[len(prefix) :].strip()
    return val or None


@dataclass
class RetrievedPaper:
    """Normalized publication metadata retrieved from PubMed or Europe PMC."""

    title: str
    abstract: str
    authors: str
    journal: str = ""
    publication_year: int | None = None
    publication_date: str = ""
    pmid: str | None = None
    doi: str | None = None
    source: str = "PubMed"
    source_url: str = ""
    is_open_access: bool = False


@dataclass
class LiteratureSearchOutcome:
    """Aggregate result returned by the literature search orchestrator."""

    publications: list = field(default_factory=list)
    source_counts: dict[str, int] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)
    used_cache_fallback: bool = False
