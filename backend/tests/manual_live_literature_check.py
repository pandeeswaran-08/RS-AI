"""
Manual live integration verification script for external APIs:
1. NCBI PubMed E-utilities
2. Europe PMC REST API
3. Optional Gemini Interactions API (when ENABLE_LLM=true and GEMINI_API_KEY is set in .env)

Run manually from `backend/` when online:
    .\.venv\Scripts\python.exe tests\manual_live_literature_check.py

Intentionally NOT named `test_*.py` so default `pytest -v` stays 100% offline.
"""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings
from app.literature.europepmc import search_europepmc
from app.literature.pubmed import search_pubmed
from app.rag.llm import get_llm_client


def main() -> None:
    settings = get_settings()
    query = "spatial transcriptomics tertiary lymphoid structures lung adenocarcinoma"

    print("[1/3] Querying live NCBI PubMed...")
    pm_papers = search_pubmed(
        query,
        max_results=3,
        timeout=settings.EXTERNAL_API_TIMEOUT_SEC,
        email=settings.NCBI_EMAIL,
        api_key=settings.NCBI_API_KEY,
    )
    print(f"  Retrieved {len(pm_papers)} PubMed papers:")
    for p in pm_papers:
        print(f"   - PMID={p.pmid} | {p.title[:80]}...")

    print("[2/3] Querying live Europe PMC...")
    epmc_papers = search_europepmc(
        query,
        max_results=3,
        timeout=settings.EXTERNAL_API_TIMEOUT_SEC,
    )
    print(f"  Retrieved {len(epmc_papers)} Europe PMC papers:")
    for p in epmc_papers:
        print(f"   - PMID={p.pmid} DOI={p.doi} | {p.title[:80]}...")

    print("[3/3] Checking configured LLM client...")
    llm = get_llm_client(settings)
    snippets = [
        f"[Pub #{i + 1} | {p.title}] {p.abstract[:400]}"
        for i, p in enumerate((pm_papers + epmc_papers)[:3])
        if p.abstract
    ]
    res = llm.generate_grounded_summary(
        question="What role do tertiary lymphoid structures play in lung adenocarcinoma?",
        evidence_snippets=snippets,
        fallback_summary="Retrieval-only fallback summary.",
    )
    print(f"  Provider={res.provider}, Model={res.model}, UsedLLM={res.used_llm}")
    if res.warning:
        print(f"  Warning: {res.warning}")
    print(f"  Summary preview: {res.text[:300]}...")


if __name__ == "__main__":
    main()
