import json

import httpx
from fastapi.testclient import TestClient

from app.agents.citation_agent import run_citation_agent
from app.agents.graph import execute_multi_agent_workflow
from app.core.config import Settings
from app.literature import service as literature_service
from app.literature.europepmc import EuropePMCClientError, search_europepmc
from app.literature.models import RetrievedPaper
from app.literature.pubmed import PubMedClientError, search_pubmed
from app.rag.chunker import chunk_text
from app.rag.evaluation import evaluate_claims_and_retrieval
from app.rag.indexer import remove_publication_from_fts
from app.rag.llm import extract_gemini_interaction_text, get_llm_client
from app.rag.retriever import FTS5BM25Retriever, OptionalSemanticAdapter
from tests.helpers import create_isolated_test_app, register_and_auth_headers


SAMPLE_PUBMED_XML = """<?xml version="1.0" encoding="utf-8"?>
<PubmedArticleSet>
  <PubmedArticle>
    <MedlineCitation>
      <PMID>39001122</PMID>
      <Article>
        <Journal>
          <JournalIssue>
            <PubDate><Year>2024</Year><Month>May</Month></PubDate>
          </JournalIssue>
          <Title>Nature Spatial Biology</Title>
        </Journal>
        <ArticleTitle>Spatial TLS and CD8+ T cell neighborhoods in human lung adenocarcinoma.</ArticleTitle>
        <Abstract>
          <AbstractText>Tertiary lymphoid structures (TLS) and CXCL13+ CD8+ T cells form spatially organized immune niches in human lung adenocarcinoma associated with checkpoint blockade response. TGF-beta pathway signaling in myofibroblastic CAFs correlates with T cell exclusion.</AbstractText>
        </Abstract>
        <AuthorList>
          <Author><LastName>Rostova</LastName><ForeName>Elena</ForeName></Author>
          <Author><LastName>Chen</LastName><ForeName>Wei</ForeName></Author>
        </AuthorList>
      </Article>
    </MedlineCitation>
    <PubmedData>
      <ArticleIdList>
        <ArticleId IdType="doi">10.1038/s41590-024-0001-x</ArticleId>
      </ArticleIdList>
    </PubmedData>
  </PubmedArticle>
</PubmedArticleSet>
"""

SAMPLE_EPMC_JSON = {
    "resultList": {
        "result": [
            {
                "pmid": "39001122",
                "doi": "10.1038/s41590-024-0001-x",
                "title": "Spatial TLS and CD8+ T cell neighborhoods in human lung adenocarcinoma.",
                "authorString": "E. Rostova, W. Chen",
                "journalTitle": "Nature Spatial Biology",
                "pubYear": "2024",
                "firstPublicationDate": "2024-05-10",
                "abstractText": "Expanded abstract: Tertiary lymphoid structures (TLS) and CXCL13+ CD8+ T cells form spatially organized immune niches in human lung adenocarcinoma.",
                "isOpenAccess": "Y",
            },
            {
                "pmid": "39009988",
                "doi": "10.1016/j.cell.2024.02.009",
                "title": "Macrophage-fibroblast spatial hubs in mouse pancreatic stroma.",
                "authorString": "A. Patel, S. Kim",
                "journalTitle": "Cell",
                "pubYear": "2024",
                "firstPublicationDate": "2024-02-15",
                "abstractText": "Contrary to prior assumptions in lymphoid niches, SPP1+ macrophages in mouse pancreatic tissue did not correlate with CD8+ infiltration and instead drove collagen remodeling via TGF-beta and JAK-STAT signaling.",
                "isOpenAccess": "N",
            },
        ]
    }
}


def test_pubmed_and_europepmc_mocked_retrieval_and_timeouts():
    def pubmed_handler(request: httpx.Request) -> httpx.Response:
        if "esearch.fcgi" in str(request.url):
            return httpx.Response(
                200,
                json={"esearchresult": {"idlist": ["39001122"]}},
            )
        if "efetch.fcgi" in str(request.url):
            return httpx.Response(200, text=SAMPLE_PUBMED_XML)
        return httpx.Response(404)

    with httpx.Client(transport=httpx.MockTransport(pubmed_handler)) as pm_client:
        papers = search_pubmed("TLS CD8 lung adenocarcinoma", max_results=5, client=pm_client)

    assert len(papers) == 1
    assert papers[0].pmid == "39001122"
    assert papers[0].doi == "10.1038/s41590-024-0001-x"
    assert papers[0].publication_year == 2024
    assert "CXCL13+" in papers[0].abstract

    def epmc_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=SAMPLE_EPMC_JSON)

    with httpx.Client(transport=httpx.MockTransport(epmc_handler)) as epmc_client:
        epmc_papers = search_europepmc("TLS CD8", max_results=5, client=epmc_client)

    assert len(epmc_papers) == 2
    assert epmc_papers[0].is_open_access is True
    assert epmc_papers[1].pmid == "39009988"

    def timeout_handler(_request: httpx.Request):
        raise httpx.TimeoutException("Simulated timeout")

    with httpx.Client(transport=httpx.MockTransport(timeout_handler)) as bad_client:
        try:
            search_pubmed("timeout", client=bad_client)
            raise AssertionError("Expected PubMedClientError on timeout")
        except PubMedClientError:
            pass

        try:
            search_europepmc("timeout", client=bad_client)
            raise AssertionError("Expected EuropePMCClientError on timeout")
        except EuropePMCClientError:
            pass


def test_deduplication_chunking_fts5_bm25_and_cache_fallback(tmp_path, monkeypatch):
    _, _, SessionLocal, _, _ = create_isolated_test_app(tmp_path)
    settings = Settings(_env_file=None, ENABLE_LLM=False, ENABLE_SEMANTIC_EMBEDDINGS=False)

    # Deduplication across PMID, DOI, and normalized title
    raw_papers = [
        RetrievedPaper(
            title="Spatial TLS in Human Lung Adenocarcinoma!",
            authors="E. Rostova",
            abstract="Short abstract.",
            journal="Nature",
            publication_year=2024,
            publication_date="2024",
            pmid="39001122",
            doi="https://doi.org/10.1038/S41590-024-0001-X",
            source="PubMed",
            source_url="https://pubmed.ncbi.nlm.nih.gov/39001122/",
        ),
        RetrievedPaper(
            title="spatial tls in human lung adenocarcinoma",
            authors="E. Rostova",
            abstract="Longer open-access abstract discussing CXCL13 and TLS CD8+ T cell niches in human lung cancer.",
            journal="Nature",
            publication_year=2024,
            publication_date="2024",
            pmid=None,
            doi="10.1038/s41590-024-0001-x",
            source="Europe PMC",
            source_url="https://europepmc.org/article/MED/39001122",
            is_open_access=True,
        ),
    ]
    deduped = literature_service.deduplicate_papers(raw_papers)
    assert len(deduped) == 1
    assert deduped[0].is_open_access is True
    assert "PubMed" in deduped[0].source and "Europe PMC" in deduped[0].source

    # Chunker sanity check
    long_text = " ".join(["Spatial TLS CD8 macrophage niche."] * 35)
    chunks = chunk_text(long_text, chunk_size=220, overlap=40)
    assert len(chunks) >= 2

    db = SessionLocal()
    try:
        pub = literature_service.cache_publications_and_index(
            db, deduped, chunk_size=300, chunk_overlap=50
        )[0]

        retriever = FTS5BM25Retriever()
        hits = retriever.retrieve(
            db,
            query="CXCL13 CD8 TLS",
            top_k=5,
            tissue_type="lung",
            organism="human",
        )
        assert len(hits) >= 1
        assert hits[0].publication_id == pub.id
        assert hits[0].relevance_score > 0.0

        # Filtering strictly to an unrelated organism or publication ID excludes it cleanly
        strict_empty = retriever.retrieve(
            db,
            query="CXCL13",
            top_k=5,
            organism="zebrafish",
            strict_metadata_filter=True,
        )
        assert strict_empty == []
        assert retriever.retrieve(db, query="CXCL13", publication_ids=[99999]) == []

        # Lazy semantic adapter stays off unless explicitly enabled
        assert OptionalSemanticAdapter(settings).is_available() is False

        # Simulate external outage -> fallback returns cached publications clearly flagged
        monkeypatch.setattr(
            literature_service,
            "search_pubmed",
            lambda *a, **kw: (_ for _ in ()).throw(PubMedClientError("NCBI offline")),
        )
        monkeypatch.setattr(
            literature_service,
            "search_europepmc",
            lambda *a, **kw: (_ for _ in ()).throw(EuropePMCClientError("EPMC offline")),
        )
        fallback_outcome = literature_service.search_and_cache_literature(
            db, query="CXCL13 TLS", settings=settings
        )
        assert fallback_outcome.used_cache_fallback is True
        assert any(p.id == pub.id for p in fallback_outcome.publications)
        assert len(fallback_outcome.warnings) >= 2

        # Removal from FTS5 index removes search hits cleanly
        remove_publication_from_fts(db, publication_id=pub.id)
        db.commit()
        after_remove = retriever.retrieve(db, query="CXCL13", top_k=5)
        assert after_remove == []
    finally:
        db.close()


def test_gemini_and_ollama_llm_abstraction_with_fallbacks():
    snippets = ["[Pub #1] CXCL13+ CD8+ T cells localize inside tertiary lymphoid structures."]

    # 1. Retrieval-only mode when disabled
    disabled_settings = Settings(
        _env_file=None, ENABLE_LLM=False, LLM_PROVIDER="gemini", GEMINI_API_KEY="secret"
    )
    res_disabled = get_llm_client(disabled_settings).generate_grounded_summary(
        question="Where do CXCL13+ CD8+ T cells localize?",
        evidence_snippets=snippets,
        fallback_summary="Deterministic retrieval summary.",
    )
    assert res_disabled.used_llm is False
    assert res_disabled.provider == "retrieval-only"
    assert res_disabled.text == "Deterministic retrieval summary."

    # 2. Gemini Interactions API payload parsing + x-goog-api-key header verification
    captured_models: list[str] = []

    def gemini_ok_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("x-goog-api-key") == "test-gemini-key"
        body = json.loads(request.content.decode("utf-8"))
        captured_models.append(body["model"])
        return httpx.Response(
            200,
            json={
                "id": "v1_test",
                "status": "completed",
                "steps": [
                    {"type": "thought", "signature": "sig"},
                    {
                        "type": "model_output",
                        "content": [
                            {
                                "type": "text",
                                "text": "CXCL13+ CD8+ T cells reside in TLS [Source 1].",
                            }
                        ],
                    },
                ],
            },
        )

    gemini_settings = Settings(
        _env_file=None,
        ENABLE_LLM=True,
        LLM_PROVIDER="gemini",
        GEMINI_API_KEY="test-gemini-key",
        GEMINI_MODEL="gemini-4-hydrogen",
        GEMINI_FALLBACK_MODEL="gemini-2.5-flash",
    )
    with httpx.Client(transport=httpx.MockTransport(gemini_ok_handler)) as mock_http:
        res_ok = get_llm_client(gemini_settings, http_client=mock_http).generate_grounded_summary(
            question="Where do CXCL13+ CD8+ T cells localize?",
            evidence_snippets=snippets,
            fallback_summary="Deterministic fallback.",
        )

    assert res_ok.used_llm is True
    assert res_ok.provider == "gemini"
    assert res_ok.model == "gemini-4-hydrogen"
    assert "[Source 1]" in res_ok.text
    assert captured_models == ["gemini-4-hydrogen"]

    # 3. Gemini 503 high-demand on primary model -> clean fallback model
    def gemini_503_then_fallback(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        if body["model"] == "gemini-4-hydrogen":
            return httpx.Response(
                503,
                json={"error": {"message": "high demand", "code": "service_unavailable"}},
            )
        return httpx.Response(
            200,
            json={
                "steps": [
                    {
                        "type": "model_output",
                        "content": [{"type": "text", "text": "Fallback Gemini summary [Source 1]."}],
                    }
                ]
            },
        )

    with httpx.Client(transport=httpx.MockTransport(gemini_503_then_fallback)) as mock_http:
        res_fb = get_llm_client(gemini_settings, http_client=mock_http).generate_grounded_summary(
            question="TLS summary",
            evidence_snippets=snippets,
            fallback_summary="Deterministic fallback.",
        )
    assert res_fb.used_llm is True
    assert res_fb.model == "gemini-2.5-flash"
    assert res_fb.warning is not None

    # 4. Ollama unreachable -> clean fallback to retrieval-only without exception
    ollama_settings = Settings(
        _env_file=None,
        ENABLE_LLM=True,
        LLM_PROVIDER="ollama",
        OLLAMA_BASE_URL="http://127.0.0.1:11434",
    )

    def ollama_down(_request: httpx.Request):
        raise httpx.ConnectError("Connection refused")

    with httpx.Client(transport=httpx.MockTransport(ollama_down)) as dead_client:
        res_ol = get_llm_client(ollama_settings, http_client=dead_client).generate_grounded_summary(
            question="Test",
            evidence_snippets=snippets,
            fallback_summary="Deterministic fallback.",
        )
    assert res_ol.used_llm is False
    assert res_ol.provider == "retrieval-only"
    assert res_ol.text == "Deterministic fallback."
    assert extract_gemini_interaction_text({"outputs": [{"text": "Legacy"}]}) == "Legacy"


def test_conditional_langgraph_no_evidence_route_and_citation_rejection(tmp_path, monkeypatch):
    app, _, SessionLocal, _, _ = create_isolated_test_app(tmp_path)
    with TestClient(app) as client:
        headers, _ = register_and_auth_headers(client)
        proj = client.post(
            "/api/v1/projects",
            headers=headers,
            json={
                "project_name": "Empty Literature Test",
                "description": "Tests conditional LangGraph no-evidence branch.",
                "tissue_type": "Brain",
                "organism": "Human",
            },
        ).json()["data"]

    monkeypatch.setattr(literature_service, "search_pubmed", lambda *a, **kw: [])
    monkeypatch.setattr(literature_service, "search_europepmc", lambda *a, **kw: [])

    settings = Settings(_env_file=None, ENABLE_LLM=False)
    db = SessionLocal()
    try:
        run, state = execute_multi_agent_workflow(
            db,
            user_id=1,
            project_id=proj["id"],
            research_question="Completely nonexistent bio-token xqzv9981",
            settings=settings,
        )
        assert run.status == "Completed"
        skipped = [
            o["agent_name"]
            for o in state["agent_outputs"]
            if o["execution_status"] == "Skipped"
        ]
        assert set(skipped) == {
            "Spatial Evidence Agent",
            "Pathway Evidence Agent",
            "Evidence Validation Agent",
        }
        assert state["citation_report"]["verified_citations_count"] == 0

        # Direct citation agent test: fabricated publication IDs must be rejected
        cit_result = run_citation_agent(
            {
                "retrieved_publications": [],
                "validated_claims": [{"publication_id": 999999, "evidence_type": "Supporting"}],
                "research_summary": {
                    "references": [{"publication_id": 999999, "title": "Fabricated Paper"}]
                },
                "agent_outputs": [],
                "execution_logs": [],
            },
            db=db,
        )
        report = cit_result["citation_report"]
        assert report["rejected_citations_count"] == 1
        assert report["citation_validity_rate"] == 0.0
        assert report["status"] == "WarningsFlagged"
    finally:
        db.close()


def test_full_8_agent_workflow_endpoints_and_evaluation(tmp_path, monkeypatch):
    def fake_pubmed(query: str, *, max_results: int = 8, **kwargs):
        return [
            RetrievedPaper(
                title="Spatial TLS and CD8+ T cell neighborhoods in human lung adenocarcinoma.",
                authors="Rostova E, Chen W",
                abstract=(
                    "Tertiary lymphoid structures (TLS) and CXCL13+ CD8+ T cells form spatial immune niches "
                    "in human lung adenocarcinoma associated with immune activation and IFN-gamma signaling."
                ),
                journal="Nature Spatial Biology",
                publication_year=2024,
                publication_date="2024-05",
                pmid="39001122",
                doi="10.1038/s41590-024-0001-x",
                source="PubMed",
                source_url="https://pubmed.ncbi.nlm.nih.gov/39001122/",
            )
        ]

    def fake_epmc(query: str, *, max_results: int = 8, **kwargs):
        return [
            RetrievedPaper(
                title="Macrophage-fibroblast spatial hubs in mouse pancreatic stroma.",
                authors="Patel A, Kim S",
                abstract=(
                    "However, in mouse pancreatic tumors, SPP1+ macrophages did not correlate with TLS "
                    "and drove TGF-beta stromal fibrosis with CD8+ T cell exclusion."
                ),
                journal="Cell",
                publication_year=2024,
                publication_date="2024-02-15",
                pmid="39009988",
                doi="10.1016/j.cell.2024.02.009",
                source="Europe PMC",
                source_url="https://europepmc.org/article/MED/39009988",
                is_open_access=True,
            )
        ]

    monkeypatch.setattr(literature_service, "search_pubmed", fake_pubmed)
    monkeypatch.setattr(literature_service, "search_europepmc", fake_epmc)

    app, _, _, _, _ = create_isolated_test_app(tmp_path)
    with TestClient(app) as client:
        headers1, _ = register_and_auth_headers(client, email="lead@spatialbio.org")
        headers2, _ = register_and_auth_headers(client, email="other@spatialbio.org")

        project = client.post(
            "/api/v1/projects",
            headers=headers1,
            json={
                "project_name": "LUAD Spatial Niche Study",
                "description": "Investigating CD8+ T cell neighborhoods and TLS.",
                "tissue_type": "Lung",
                "organism": "Human",
                "research_context": "Adenocarcinoma",
            },
        ).json()["data"]

        # 1. Literature search + listing + detail
        lit_resp = client.post(
            "/api/v1/literature/search",
            headers=headers1,
            json={"query": "TLS CD8 lung adenocarcinoma", "max_results": 5},
        )
        assert lit_resp.status_code == 200
        pubs = lit_resp.json()["data"]["publications"]
        assert len(pubs) == 2

        list_resp = client.get("/api/v1/literature", headers=headers1)
        assert list_resp.status_code == 200
        assert list_resp.json()["data"]["total"] == 2

        detail_resp = client.get(f"/api/v1/literature/{pubs[0]['id']}", headers=headers1)
        assert detail_resp.status_code == 200

        # 2. Standalone RAG query endpoint
        rag_resp = client.post(
            "/api/v1/rag/query",
            headers=headers1,
            json={
                "project_id": project["id"],
                "research_question": "How do TLS and CD8+ T cell neighborhoods relate to TGF-beta in lung adenocarcinoma?",
                "tissue_type": "Lung",
                "organism": "Human",
                "cell_types": ["CD8+ T cell"],
                "maximum_publications": 5,
            },
        )
        assert rag_resp.status_code == 200
        rag_data = rag_resp.json()["data"]
        assert rag_data["query_id"] >= 1
        assert len(rag_data["evidence_chunks"]) >= 1
        assert rag_data["used_llm"] is False

        # 3. Upload a spatial CSV dataset and run the full 8-agent workflow with dataset_id
        csv_upload = client.post(
            "/api/v1/datasets/upload",
            headers=headers1,
            data={"project_id": str(project["id"]), "tissue_type": "Lung", "organism": "Human"},
            files={
                "file": (
                    "luad_spots.csv",
                    b"barcode,x,y,cell_type,CXCL13\nspot_1,10,20,CD8+ T cell,3.8\nspot_2,14,22,Macrophage,0.5\n",
                    "text/csv",
                )
            },
        )
        assert csv_upload.status_code == 201
        uploaded_ds_id = csv_upload.json()["data"]["dataset"]["id"]

        run_resp = client.post(
            "/api/v1/agents/run",
            headers=headers1,
            json={
                "project_id": project["id"],
                "dataset_id": uploaded_ds_id,
                "research_question": "Analyze TLS CD8+ T cell spatial neighborhoods and TGF-beta pathway evidence in human lung adenocarcinoma.",
                "research_context": {
                    "tissue_type": "Lung",
                    "organism": "Human",
                    "disease_context": "Adenocarcinoma",
                    "cell_types": ["CD8+ T cell", "macrophage"],
                },
                "max_publications": 5,
            },
        )
        assert run_resp.status_code == 201
        exec_data = run_resp.json()["data"]
        run_id = exec_data["run"]["id"]
        query_id = exec_data["query_id"]
        assert exec_data["run"]["status"] == "Completed"
        assert exec_data["citation_report"]["citation_validity_rate"] == 1.0

        # Check persisted outputs, evidence, runs list, and research summary/references
        runs_resp = client.get("/api/v1/agents/runs", headers=headers1)
        assert runs_resp.status_code == 200 and len(runs_resp.json()["data"]) == 1

        outputs_resp = client.get(f"/api/v1/agents/runs/{run_id}/outputs", headers=headers1)
        assert outputs_resp.status_code == 200
        outputs = outputs_resp.json()["data"]
        assert len(outputs) == 8
        assert [o["agent_name"] for o in outputs] == [
            "Research Query Agent",
            "Literature Retrieval Agent",
            "Tissue & Cell Context Agent",
            "Spatial Evidence Agent",
            "Pathway Evidence Agent",
            "Evidence Validation Agent",
            "Research Synthesis Agent",
            "Citation Validation Agent",
        ]
        tissue_out = json.loads(outputs[2]["output_json"])
        assert tissue_out["dataset_attached"] is True
        assert tissue_out["dataset_file_inspection"]["file_read_from_disk"] is True
        assert "Macrophage" in tissue_out["dataset_file_inspection"]["detected_cell_types"]

        ev_resp = client.get(f"/api/v1/agents/runs/{run_id}/evidence", headers=headers1)
        assert ev_resp.status_code == 200
        evidence = ev_resp.json()["data"]
        assert len(evidence) >= 1
        ev_types = {e["evidence_type"] for e in evidence}
        assert "Supporting" in ev_types or "Conflicting" in ev_types

        summary_resp = client.get(f"/api/v1/research/{query_id}/summary", headers=headers1)
        assert summary_resp.status_code == 200
        assert summary_resp.json()["data"]["agent_run_id"] == run_id

        refs_resp = client.get(f"/api/v1/research/{query_id}/references", headers=headers1)
        assert refs_resp.status_code == 200
        assert len(refs_resp.json()["data"]) >= 1

        # Literature filters & persisted research query history
        oa_list = client.get(
            "/api/v1/literature?open_access_only=true&limit=20", headers=headers1
        )
        assert oa_list.status_code == 200
        assert oa_list.json()["data"]["open_access_count"] >= 1

        q_hist = client.get("/api/v1/research/queries", headers=headers1)
        assert q_hist.status_code == 200
        assert len(q_hist.json()["data"]) >= 2

        # Fast server-side Research Report compile, persistence, update, isolation, delete
        compiled_resp = client.post(
            "/api/v1/reports/compile",
            headers=headers1,
            json={
                "project_id": project["id"],
                "dataset_id": uploaded_ds_id,
                "agent_run_id": run_id,
                "query_id": query_id,
                "report_status": "Finalized",
            },
        )
        assert compiled_resp.status_code == 201
        rep = compiled_resp.json()["data"]
        assert len(rep["sections"]) == 10
        assert rep["citation_count"] >= 1

        list_reps = client.get("/api/v1/reports", headers=headers1)
        assert list_reps.status_code == 200 and len(list_reps.json()["data"]) == 1

        upd_rep = client.put(
            f"/api/v1/reports/{rep['id']}",
            headers=headers1,
            json={"report_status": "In Review"},
        )
        assert upd_rep.status_code == 200
        assert upd_rep.json()["data"]["report_status"] == "In Review"

        # Ownership enforcement across accounts
        assert client.get(f"/api/v1/agents/runs/{run_id}", headers=headers2).status_code == 404
        assert client.get(f"/api/v1/research/{query_id}/summary", headers=headers2).status_code == 404
        assert client.delete(f"/api/v1/reports/{rep['id']}", headers=headers2).status_code == 404

        del_rep = client.delete(f"/api/v1/reports/{rep['id']}", headers=headers1)
        assert del_rep.status_code == 200
        assert client.get("/api/v1/reports", headers=headers1).json()["data"] == []

    # 4. Evaluation module check with labelled ground-truth IDs
    pub_ids = [p["id"] for p in pubs]
    metrics = evaluate_claims_and_retrieval(
        retrieved_pub_ids=pub_ids,
        expected_relevant_ids={pub_ids[0]},
        claims=[
            {"evidence_type": "Supporting", "publication_id": pub_ids[0]},
            {"evidence_type": "Insufficient", "publication_id": pub_ids[1]},
        ],
        cited_pub_ids=[pub_ids[0], pub_ids[1]],
        k=2,
    )
    assert metrics.precision_at_k == 0.5
    assert metrics.recall_at_k == 1.0
    assert metrics.citation_validity_rate == 1.0
    assert metrics.evidence_coverage == 0.5
    assert metrics.unsupported_claim_rate == 0.5
