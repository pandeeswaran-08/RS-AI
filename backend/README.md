# SpatialBioAI Backend (Phase 2 & Phase 2B Agentic RAG)

Lightweight **FastAPI + SQLite (SQLAlchemy 2.x + FTS5) + LangGraph** backend designed for resource-constrained Windows 11 development machines (CPU-first, zero Docker, zero Redis, zero Celery, zero heavy GPU models at startup).

## Architecture Overview

- **Framework:** FastAPI + Uvicorn (single lightweight process; sequential `_WORKFLOW_EXECUTION_LOCK` ensures one RAG workflow executes at a time on 8 GB RAM)
- **Database & Full-Text Search:** Local SQLite (`./data/spatialbioai.db`) with foreign keys, WAL journaling, and **SQLite FTS5 (`document_chunks_fts`) + BM25 ranking**
- **Scientific Literature Connectors (`app/literature/`):**
  - **PubMed:** Live NCBI E-utilities (`esearch.fcgi` + `efetch.fcgi` XML parser)
  - **Europe PMC:** Live Europe PMC REST API JSON client
  - Deduplication by PMID, DOI, and normalized title + SQLite caching and explicit offline cache fallback
- **RAG Pipeline (`app/rag/`):**
  - Sentence-aware chunking, SQLite FTS5 indexer/retriever (`FTS5BM25Retriever`), optional lazy CPU semantic adapter (`OptionalSemanticAdapter`), and retrieval/citation evaluation metrics (`precision_at_k`, `recall_at_k`, `citation_validity_rate`, `evidence_coverage`, `unsupported_claim_rate`)
- **8-Agent LangGraph Workflow (`app/agents/`):**
  1. `Research Query Agent`
  2. `Literature Retrieval Agent`
  3. `Tissue & Cell Context Agent`
  4. `Spatial Evidence Agent` (conditional skip if zero evidence chunks exist)
  5. `Pathway Evidence Agent`
  6. `Evidence Validation Agent` (`Supporting` / `Conflicting` / `Indirect` / `Insufficient`, correlation-vs-causation checks)
  7. `Research Synthesis Agent`
  8. `Citation Validation Agent` (verifies every reference against SQLite PMID/DOI/URL provenance and rejects ungrounded citations)
- **Optional LLM Synthesis (`app/rag/llm.py`):**
  - Core literature retrieval, BM25 ranking, and citation validation work 100% in retrieval-only mode (`ENABLE_LLM=false`).
  - Optionally connects to **Google Gemini Interactions API** (`POST https://generativelanguage.googleapis.com/v1beta/interactions` via `GEMINI_API_KEY` & `GEMINI_MODEL`, defaulting to `gemini-4-hydrogen` with automatic fallback on 5xx spikes or retrieval-only fallback) or a local **Ollama** instance (`OLLAMA_BASE_URL` / `OLLAMA_MODEL`).
- **Documentation:** Swagger UI (`/docs`), ReDoc (`/redoc`), and [API_INTEGRATION.md](./API_INTEGRATION.md)

---

## Windows 11 Setup Instructions

### 1. Open PowerShell in `backend/`

```powershell
cd backend
```

### 2. Create & Activate Python 3.11 Virtual Environment

```powershell
python -m venv .venv
.venv\Scripts\activate
```

> If PowerShell blocks script activation, run once in the current user scope:
> `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`

### 3. Install Lightweight Dependencies

```powershell
pip install -r requirements.txt
```

### 4. Configure Environment

Copy `.env.example` to `.env` and fill in optional credentials (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

To enable optional Gemini Interactions synthesis locally in `.env`:

```env
ENABLE_LLM=true
LLM_PROVIDER="gemini"
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-4-hydrogen"
```

Or keep `ENABLE_LLM=false` for pure CPU retrieval-only mode.

### 5. Run the FastAPI Server

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 6. Verify Endpoints & Interactive Docs

- **Swagger UI:** http://127.0.0.1:8000/docs
- **ReDoc:** http://127.0.0.1:8000/redoc
- **Health Check:** http://127.0.0.1:8000/api/v1/health

---

## Running Tests (Pytest – 100% Offline)

Automated tests mock PubMed, Europe PMC, Gemini, and Ollama HTTP calls and run against isolated temporary SQLite databases (never modifying `./data/spatialbioai.db`):

```powershell
pytest -v
```

### Optional Manual Live API Check (Requires Internet)

To manually test live NCBI PubMed, Europe PMC, and configured LLM connectivity:

```powershell
.\.venv\Scripts\python.exe tests\manual_live_literature_check.py
```

---

## Checking Backend Process Memory Usage on Windows 11

While `uvicorn` is running, inspect its actual memory footprint from another PowerShell window:

```powershell
Get-Process python,uvicorn -ErrorAction SilentlyContinue | Select-Object ProcessName, Id, @{Name="WorkingSetMB";Expression={[math]::Round($_.WorkingSet64 / 1MB, 2)}}
```

Or open **Task Manager (`Ctrl + Shift + Esc`) → Details / Processes** and filter for `uvicorn` / `python`.

---

## Windows 11 Python & SQLite Troubleshooting

1. **`python` is not recognized or opens Microsoft Store:**
   - Ensure Python 3.11 is installed and checked *"Add python.exe to PATH"*, or run `py -3.11 -m venv .venv`.
2. **Windows Application Control blocks `.venv\Scripts\uvicorn.exe` or `pytest.exe`:**
   - Run modules directly through the virtual environment Python interpreter instead:
     ```powershell
     .venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
     .venv\Scripts\python.exe -m pytest -v
     ```
3. **`sqlite3.OperationalError: unable to open database file`:**
   - Verify you are running `uvicorn` from inside the `backend/` folder so `./data/spatialbioai.db` resolves properly, and ensure antivirus/OneDrive sync is not locking the `data/` folder.
4. **`database is locked` when testing manually:**
   - WAL mode and a 15-second connection timeout are already enabled; avoid keeping DB browser tools open with uncommitted transactions on `data/spatialbioai.db`.
5. **Port `8000` already in use:**
   - Run on another port (e.g., `uvicorn app.main:app --reload --port 8001`).
