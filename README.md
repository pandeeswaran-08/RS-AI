# SpatialBioAI (`RS-AI`)

**Spatially-Aware Multi-Agent RAG for Cellular Neighborhood and Tissue Microenvironment Analysis**

SpatialBioAI is a full-stack scientific research platform combining an interactive **React + TypeScript + Plotly** spatial transcriptomics workspace with a lightweight **FastAPI + SQLite (FTS5 BM25) + LangGraph** multi-agent Retrieval-Augmented Generation (RAG) backend. It is engineered to run CPU-first on resource-constrained machines (zero Docker, zero Redis, zero Celery, zero heavy GPU models at startup).

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [8-Agent LangGraph Workflow](#8-agent-langgraph-workflow)
- [API Endpoints Overview](#api-endpoints-overview)
- [Frontend Workspace Features](#frontend-workspace-features)
- [Getting Started (Windows 11 / Local Setup)](#getting-started-windows-11--local-setup)
- [Environment Configuration](#environment-configuration)
- [Deploying Backend on Render](#deploying-backend-on-render)
- [Deploying Frontend on Vercel](#deploying-frontend-on-vercel)
- [Running Tests & Builds](#running-tests--builds)
- [Troubleshooting](#troubleshooting)

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Frontend (React + Vite)                      │
│  Dashboard · Projects · Datasets · Spatial Analysis · Agents · RAG   │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ REST API (/api/v1)
┌──────────────────────────────────▼───────────────────────────────────┐
│                       Backend (FastAPI + Uvicorn)                    │
│  Auth (JWT/bcrypt) · Projects · Streaming Uploads · Reports          │
├──────────────────────────────────┬───────────────────────────────────┤
│      LangGraph 8-Agent Flow      │     Literature & RAG Engine       │
│  Query → Literature → Tissue →   │  PubMed (E-utilities) & EuropePMC │
│  Spatial → Pathway → Validation  │  Sentence Chunker + FTS5 BM25     │
│  → Synthesis → Citation Check    │  Optional Gemini / Ollama LLM     │
├──────────────────────────────────┴───────────────────────────────────┤
│                    SQLite (WAL + FTS5 + Provenance)                  │
└──────────────────────────────────────────────────────────────────────┘
```

### Key Design Principles

- **CPU-First & Lightweight:** Runs in a single Uvicorn process with a sequential `_WORKFLOW_EXECUTION_LOCK` so RAG workflows execute safely on 8 GB RAM machines.
- **100% Retrieval-Capable Without an LLM:** Literature search, SQLite FTS5 BM25 ranking, and strict citation provenance validation work out of the box with `ENABLE_LLM=false`.
- **Grounded Citations:** Every claim and reference produced by the synthesis pipeline is verified against SQLite PMID/DOI/URL provenance; ungrounded citations are rejected.
- **Optional LLM Synthesis:** Supports **Google Gemini Interactions API** (with automatic fallback) or a local **Ollama** instance when `ENABLE_LLM=true`.

---

## Tech Stack

### Backend (`backend/`)
- **Web Framework:** FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`
- **Database & Search:** SQLAlchemy 2.0, SQLite with WAL mode & **FTS5 (`document_chunks_fts`) + BM25**
- **Agent Orchestration:** LangGraph (`app/agents/`)
- **Literature Connectors:** Live NCBI PubMed (`esearch.fcgi` / `efetch.fcgi` XML) and Europe PMC REST API via `httpx`, with PMID/DOI/title deduplication and SQLite offline cache fallback
- **Security:** JWT (`PyJWT`) + `bcrypt` password hashing
- **Testing:** `pytest` (100% offline with mocked HTTP clients and isolated temp SQLite DBs)

### Frontend (`frontend/`)
- **Framework:** React 19, TypeScript, Vite 8, React Router v7
- **Styling & UI:** Tailwind CSS v4, Lucide Icons, `class-variance-authority`, `clsx`, `tailwind-merge`
- **Scientific Visualization:** `plotly.js-dist-min` & `react-plotly.js`

---

## Repository Structure

```text
RS AI/
├── backend/
│   ├── app/
│   │   ├── agents/          # 8-agent LangGraph workflow & state definitions
│   │   ├── api/v1/          # Versioned FastAPI routers & endpoint handlers
│   │   ├── core/            # Config, logging, JWT/bcrypt security
│   │   ├── database/        # SQLAlchemy engine, session & FTS5 setup
│   │   ├── literature/      # PubMed & Europe PMC async HTTP clients & models
│   │   ├── models/          # ORM models (User, Project, Dataset, Publication, RAG, Agent, Report)
│   │   ├── rag/             # Chunker, FTS5 indexer/retriever, evaluation metrics, LLM client
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── services/        # Business logic (auth, projects, datasets)
│   │   ├── utils/           # Standard JSON response envelopes
│   │   └── main.py          # FastAPI application entrypoint
│   ├── tests/               # Offline pytest suite + manual live API check script
│   ├── API_INTEGRATION.md   # Detailed REST API contract & JSON envelopes
│   ├── README.md            # Backend-specific documentation
│   ├── requirements.txt     # Python dependencies
│   └── .env.example         # Backend environment template
├── frontend/
│   ├── src/
│   │   ├── components/      # Layout, UI primitives, agents, datasets, literature, projects, reports
│   │   ├── context/         # AuthContext & WorkspaceContext
│   │   ├── data/mock/       # Illustrative preview datasets for UI exploration
│   │   ├── pages/           # Dashboard, Projects, Datasets, SpatialAnalysis, Agents, Literature, Reports, Settings
│   │   ├── routes/          # AppRouter configuration
│   │   ├── services/        # API client layer
│   │   ├── styles/          # Global Tailwind CSS styles
│   │   ├── types/           # TypeScript interfaces & Plotly declarations
│   │   └── utils/           # Exporters & client-side file validation
│   ├── package.json         # Node dependencies & scripts
│   ├── README.md            # Frontend-specific documentation
│   └── .env.example         # Frontend environment template
├── .gitignore
└── README.md
```

---

## 8-Agent LangGraph Workflow

Located in `backend/app/agents/`, the multi-agent pipeline orchestrates spatial biology research queries through eight specialized nodes:

1. **Research Query Agent** (`query_agent.py`) — Parses and structures the biological research question.
2. **Literature Retrieval Agent** (`literature_agent.py`) — Fetches and deduplicates papers from PubMed & Europe PMC, indexing chunks into SQLite FTS5.
3. **Tissue & Cell Context Agent** (`tissue_context_agent.py`) — Extracts tissue microenvironment, anatomical, and cell-type context.
4. **Spatial Evidence Agent** (`spatial_evidence_agent.py`) — Evaluates spatial transcriptomics & cellular neighborhood evidence (conditionally skipped if zero evidence chunks exist).
5. **Pathway Evidence Agent** (`pathway_agent.py`) — Identifies signaling pathways and molecular mechanisms.
6. **Evidence Validation Agent** (`validation_agent.py`) — Classifies evidence (`Supporting`, `Conflicting`, `Indirect`, `Insufficient`) and performs correlation-vs-causation checks.
7. **Research Synthesis Agent** (`synthesis_agent.py`) — Compiles structured findings (via retrieval synthesis or optional Gemini/Ollama LLM).
8. **Citation Validation Agent** (`citation_agent.py`) — Verifies every citation against stored SQLite PMID/DOI/URL provenance and rejects ungrounded references.

---

## API Endpoints Overview

All backend routes are mounted under `/api/v1` (see `backend/API_INTEGRATION.md` for full request/response schemas):

| Route Group | Module | Description |
| :--- | :--- | :--- |
| `/api/v1/health` | `health.py` | Service & SQLite database health check |
| `/api/v1/auth` | `auth.py` | User registration, login, and JWT token issuance |
| `/api/v1/users` | `users.py` | Researcher profile management |
| `/api/v1/projects` | `projects.py` | CRUD operations for spatial research projects |
| `/api/v1/datasets` | `datasets.py` | Streaming dataset uploads (`.h5ad`, `.csv`, `.mtx`, `.tif`, `.tiff`) & metadata |
| `/api/v1/literature` | `literature.py` | Live PubMed & Europe PMC search and local cache management |
| `/api/v1/rag` | `rag.py` | Indexing, BM25 retrieval, and RAG evaluation metrics |
| `/api/v1/agents` | `agents.py` | Agent status and workflow execution logs |
| `/api/v1/research` | `research.py` | End-to-end 8-agent LangGraph research synthesis |
| `/api/v1/reports` | `reports.py` | Structured research report generation & retrieval |

Interactive API documentation when the backend is running:
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`

---

## Frontend Workspace Features

- **Dashboard:** Research KPIs, quick actions, gene expression & cell population overview, agent status list, and recent projects.
- **Research Projects & Details:** Grid/table views, filtering, project creation dialog, and 5-tab project workspace (`Overview`, `Datasets`, `Analyses`, `Agent Activity`, `Reports`).
- **Datasets:** Drag-and-drop validator (`.h5ad`, `.csv`, `.mtx`, `.tif`, `.tiff`), searchable/sortable table, and metadata drawer.
- **Spatial Analysis Workspace:** Interactive Plotly gene expression heatmaps, distribution histograms, cell population donuts, spatial tissue coordinate scatter maps, and neighborhood co-occurrence enrichment tables.
- **AI Agents:** Multi-agent workflow pipeline canvas, live status cards, execution timeline, and log stream.
- **Literature & RAG:** Publication search, retrieved evidence viewer, research Q&A, and verified citation tables.
- **Research Reports:** Structured 10-section report preview and export utilities.
- **Settings & Profile:** Account settings, appearance toggles, storage overview, and researcher profile.

---

## Getting Started (Windows 11 / Local Setup)

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**

### 1. Backend Setup

```powershell
cd backend

# Create and activate virtual environment
python -m venv .venv
.venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
Copy-Item .env.example .env

# Start the FastAPI server
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

> If PowerShell blocks script activation, run once:
> `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`

### 2. Frontend Setup

Open a second terminal:

```powershell
cd frontend

# Install dependencies
npm install

# Configure environment variables
Copy-Item .env.example .env

# Start the Vite dev server (default: http://localhost:5173)
npm run dev
```

---

## Environment Configuration

### Backend (`backend/.env`)
Key variables in `backend/.env.example`:
- `DATABASE_URL` — Defaults to `sqlite:///./data/spatialbioai.db`
- `UPLOAD_DIR` — Defaults to `./uploads` (`MAX_UPLOAD_BYTES=5368709120`)
- `CORS_ORIGINS` — Defaults to `["http://localhost:5173","http://127.0.0.1:5173"]`
- `SECRET_KEY` — JWT signing secret (replace in production)
- `NCBI_EMAIL` / `NCBI_API_KEY` — Optional NCBI E-utilities credentials for higher rate limits
- `ENABLE_LLM` — `false` by default (pure CPU retrieval mode). Set `true` with `LLM_PROVIDER="gemini"` (`GEMINI_API_KEY`, `GEMINI_MODEL="gemini-4-hydrogen"`) or `LLM_PROVIDER="ollama"` (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`)
- `ENABLE_SEMANTIC_EMBEDDINGS` — `false` by default to minimize RAM usage

### Frontend (`frontend/.env`)
- `VITE_API_BASE_URL` — Defaults to `http://127.0.0.1:8000/api/v1`

---

## Deploying Backend on Render

A [`render.yaml`](./render.yaml) Blueprint is included at the repository root.

### Option A: Blueprint Deploy (Recommended)
1. Push your repository to GitHub (already configured).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New + → Blueprint** and select `pandeeswaran-08/RS-AI`.
3. Render automatically reads `render.yaml` (`rootDir: backend`, Python `3.11.11`, health check `/api/v1/health`, auto-generated `SECRET_KEY`).
4. Set `CORS_ORIGINS` to include your deployed frontend URL (comma-separated, no `*`), and optionally set `ENABLE_LLM=true` + `GEMINI_API_KEY`.

### Option B: Manual Web Service
- **Root Directory:** `backend`
- **Runtime:** `Python 3` (`PYTHON_VERSION=3.11.11`)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/api/v1/health`

> **Note on SQLite on Render Free Tier:** Render's free tier uses ephemeral disk storage, so `./data/spatialbioai.db` and `./uploads` reset on redeploy/spin-down. For persistent storage, attach a Render Disk (paid tier) and point `DATABASE_URL` and `UPLOAD_DIR` to the mounted disk path.

---

## Deploying Frontend on Vercel

1. In [Vercel](https://vercel.com/), click **Add New… → Project** and import `pandeeswaran-08/RS-AI`.
2. Set **Root Directory** to `frontend`.
3. Keep the detected **Vite** framework preset (`npm run build`, output directory `dist`).
4. `frontend/vercel.json` handles SPA client-side routing rewrites, and `frontend/.env.production` points `VITE_API_BASE_URL` to `https://rs-ai-g4cx.onrender.com/api/v1`.
5. Click **Deploy**. (If you use a custom domain on Vercel, add that domain to `CORS_ORIGINS` in your Render backend environment settings.)

---

## Running Tests & Builds

### Backend Tests (100% Offline)
```powershell
cd backend
.venv\Scripts\python.exe -m pytest -v
```

### Optional Live Literature & LLM Check (Requires Internet)
```powershell
cd backend
.venv\Scripts\python.exe tests\manual_live_literature_check.py
```

### Frontend Typecheck & Production Build
```powershell
cd frontend
npm run typecheck
npm run build
npm run preview
```

---

## Troubleshooting

- **Windows Application Control blocks `.venv\Scripts\uvicorn.exe` or `pytest.exe`:**
  Run via Python module mode: `.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`.
- **`sqlite3.OperationalError: unable to open database file`:**
  Run `uvicorn` from inside `backend/` so `./data/spatialbioai.db` resolves correctly, and ensure OneDrive/antivirus is not locking `backend/data/`.
- **Port `8000` already in use:**
  Start on an alternate port: `uvicorn app.main:app --reload --port 8001`.
