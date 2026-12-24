import httpx

from app.literature._http import request_with_retry
from app.literature.models import RetrievedPaper, clean_scientific_text, normalize_doi

EUROPEPMC_SEARCH_URL = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"


class EuropePMCClientError(RuntimeError):
    """Raised when Europe PMC REST API cannot fulfill a request."""


def parse_europepmc_json(payload: dict) -> list[RetrievedPaper]:
    """Parse Europe PMC core JSON response into normalized RetrievedPaper objects."""
    results = payload.get("resultList", {}).get("result", [])
    papers: list[RetrievedPaper] = []

    for row in results:
        title = clean_scientific_text(row.get("title"))
        if not title:
            continue

        abstract = clean_scientific_text(row.get("abstractText"))
        authors = clean_scientific_text(row.get("authorString"))
        journal = clean_scientific_text(
            row.get("journalTitle") or row.get("bookOrReportDetails", {}).get("publisher")
        )
        pmid = str(row["pmid"]).strip() if row.get("pmid") else None
        pmcid = str(row["pmcid"]).strip() if row.get("pmcid") else None
        doi = normalize_doi(row.get("doi"))

        pub_year: int | None = None
        if row.get("pubYear") and str(row["pubYear"]).isdigit():
            pub_year = int(row["pubYear"])
        pub_date = str(row.get("firstPublicationDate") or (pub_year or "")).strip()[:32]
        is_oa = str(row.get("isOpenAccess", "N")).upper() == "Y"

        source_url = ""
        url_entries = row.get("fullTextUrlList", {}).get("fullTextUrl", [])
        if isinstance(url_entries, list) and url_entries:
            source_url = str(url_entries[0].get("url") or "").strip()
        if not source_url and pmcid:
            source_url = f"https://europepmc.org/article/PMC/{pmcid}"
        elif not source_url and pmid:
            source_url = f"https://europepmc.org/article/MED/{pmid}"
        elif not source_url and doi:
            source_url = f"https://doi.org/{doi}"

        papers.append(
            RetrievedPaper(
                title=title,
                abstract=abstract,
                authors=authors,
                journal=journal,
                publication_year=pub_year,
                publication_date=pub_date,
                pmid=pmid,
                doi=doi,
                source="Europe PMC",
                source_url=source_url,
                is_open_access=is_oa,
            )
        )
    return papers


def search_europepmc(
    query: str,
    *,
    max_results: int = 8,
    timeout: float = 12.0,
    client: httpx.Client | None = None,
) -> list[RetrievedPaper]:
    """Query Europe PMC REST API and return normalized publications."""
    cleaned_query = query.strip()
    if not cleaned_query:
        return []

    owns_client = client is None
    http = client or httpx.Client(timeout=timeout)
    try:
        params: dict[str, str | int] = {
            "query": cleaned_query,
            "format": "json",
            "resultType": "core",
            "pageSize": max(1, min(max_results, 25)),
        }
        resp = request_with_retry(
            http,
            EUROPEPMC_SEARCH_URL,
            params,
            error_cls=EuropePMCClientError,
            service_name="Europe PMC",
        )
        return parse_europepmc_json(resp.json())
    except ValueError as exc:
        raise EuropePMCClientError(f"Unexpected Europe PMC JSON response: {exc}") from exc
    finally:
        if owns_client:
            http.close()
