import xml.etree.ElementTree as ET

import httpx

from app.literature._http import request_with_retry
from app.literature.models import RetrievedPaper, clean_scientific_text, normalize_doi

ESEARCH_URL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"
EFETCH_URL = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"

_MONTH_MAP = {
    "jan": "01", "feb": "02", "mar": "03", "apr": "04",
    "may": "05", "jun": "06", "jul": "07", "aug": "08",
    "sep": "09", "oct": "10", "nov": "11", "dec": "12",
}


class PubMedClientError(RuntimeError):
    """Raised when PubMed E-utilities cannot fulfill a request."""


def _extract_elem_text(elem: ET.Element | None) -> str:
    if elem is None:
        return ""
    return clean_scientific_text("".join(elem.itertext()))


def parse_pubmed_xml(xml_text: str) -> list[RetrievedPaper]:
    """Parse PubMed efetch XML payload into normalized RetrievedPaper objects."""
    if not xml_text.strip():
        return []

    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise PubMedClientError(f"Invalid XML received from PubMed: {exc}") from exc

    papers: list[RetrievedPaper] = []
    for article in root.findall(".//PubmedArticle"):
        medline = article.find("./MedlineCitation")
        if medline is None:
            continue

        pmid = _extract_elem_text(medline.find("./PMID")) or None
        art = medline.find("./Article")
        if art is None:
            continue

        title = _extract_elem_text(art.find("./ArticleTitle"))
        if not title:
            continue

        abstract_parts: list[str] = []
        for ab_node in art.findall("./Abstract/AbstractText"):
            part = _extract_elem_text(ab_node)
            if not part:
                continue
            label = ab_node.attrib.get("Label", "").strip()
            abstract_parts.append(f"{label}: {part}" if label else part)
        abstract = " ".join(abstract_parts).strip()

        authors_list: list[str] = []
        for author_node in art.findall("./AuthorList/Author"):
            last = _extract_elem_text(author_node.find("./LastName"))
            fore = _extract_elem_text(author_node.find("./ForeName"))
            initials = _extract_elem_text(author_node.find("./Initials"))
            coll = _extract_elem_text(author_node.find("./CollectiveName"))
            if last:
                given = fore or initials
                authors_list.append(f"{last}, {given}".strip(", "))
            elif coll:
                authors_list.append(coll)

        journal = (
            _extract_elem_text(art.find("./Journal/Title"))
            or _extract_elem_text(art.find("./Journal/ISOAbbreviation"))
        )

        pub_year: int | None = None
        pub_date_str = ""
        pub_date_node = art.find("./Journal/JournalIssue/PubDate")
        if pub_date_node is not None:
            year_txt = _extract_elem_text(pub_date_node.find("./Year"))
            month_txt = _extract_elem_text(pub_date_node.find("./Month"))
            day_txt = _extract_elem_text(pub_date_node.find("./Day"))
            medline_date = _extract_elem_text(pub_date_node.find("./MedlineDate"))
            if year_txt.isdigit():
                pub_year = int(year_txt)
                month_num = _MONTH_MAP.get(month_txt.lower()[:3], month_txt.zfill(2) if month_txt.isdigit() else "")
                if month_num and day_txt.isdigit():
                    pub_date_str = f"{pub_year}-{month_num}-{day_txt.zfill(2)}"
                elif month_num:
                    pub_date_str = f"{pub_year}-{month_num}"
                else:
                    pub_date_str = str(pub_year)
            elif medline_date:
                pub_date_str = medline_date[:32]
                digits = "".join(ch for ch in medline_date[:4] if ch.isdigit())
                if len(digits) == 4:
                    pub_year = int(digits)

        doi: str | None = None
        for aid in article.findall("./PubmedData/ArticleIdList/ArticleId"):
            if aid.attrib.get("IdType") == "doi":
                doi = normalize_doi(_extract_elem_text(aid))
                if doi:
                    break

        source_url = f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/" if pmid else ""
        papers.append(
            RetrievedPaper(
                title=title,
                abstract=abstract,
                authors="; ".join(authors_list),
                journal=journal,
                publication_year=pub_year,
                publication_date=pub_date_str,
                pmid=pmid,
                doi=doi,
                source="PubMed",
                source_url=source_url,
                is_open_access=False,
            )
        )
    return papers


def search_pubmed(
    query: str,
    *,
    max_results: int = 8,
    timeout: float = 12.0,
    email: str = "",
    api_key: str = "",
    client: httpx.Client | None = None,
) -> list[RetrievedPaper]:
    """Query NCBI E-utilities (esearch + efetch) and return normalized publications."""
    cleaned_query = query.strip()
    if not cleaned_query:
        return []

    common_params: dict[str, str | int] = {"tool": "SpatialBioAI"}
    if email:
        common_params["email"] = email
    if api_key:
        common_params["api_key"] = api_key

    owns_client = client is None
    http = client or httpx.Client(timeout=timeout)
    try:
        search_params: dict[str, str | int] = {
            **common_params,
            "db": "pubmed",
            "term": cleaned_query,
            "retmode": "json",
            "retmax": max(1, min(max_results, 25)),
            "sort": "relevance",
        }
        search_resp = request_with_retry(
            http,
            ESEARCH_URL,
            search_params,
            error_cls=PubMedClientError,
            service_name="PubMed",
        )
        search_json = search_resp.json()
        pmids = search_json.get("esearchresult", {}).get("idlist", [])
        if not pmids:
            return []

        fetch_params: dict[str, str | int] = {
            **common_params,
            "db": "pubmed",
            "id": ",".join(str(p) for p in pmids),
            "retmode": "xml",
        }
        fetch_resp = request_with_retry(
            http,
            EFETCH_URL,
            fetch_params,
            error_cls=PubMedClientError,
            service_name="PubMed",
        )
        return parse_pubmed_xml(fetch_resp.text)
    except ValueError as exc:
        raise PubMedClientError(f"Unexpected PubMed JSON response: {exc}") from exc
    finally:
        if owns_client:
            http.close()
