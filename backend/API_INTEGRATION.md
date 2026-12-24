# SpatialBioAI Frontend-Backend API Integration Specification

This document describes the Phase 2 REST API contract prepared for future integration with the Phase 1 React frontend.

---

## Base Configuration

- **Development Base URL:** `http://127.0.0.1:8000`
- **API Version:** `v1`
- **API Prefix:** `/api/v1`
- **Full Base Endpoint URL:** `http://127.0.0.1:8000/api/v1`
- **Allowed Local CORS Origins:** `http://localhost:5173`, `http://127.0.0.1:5173`
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`

---

## Standard JSON Response Envelopes

### Success Envelope

```json
{
  "success": true,
  "message": "Project retrieved successfully",
  "data": {}
}
```

### Error Envelope

```json
{
  "success": false,
  "message": "Research project 99 was not found.",
  "error": {
    "code": "NOT_FOUND"
  }
}
```

### Validation Error (`422 Unprocessable Entity`)

```json
{
  "success": false,
  "message": "Request validation failed.",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "body.tissue_type",
        "message": "Field required",
        "type": "missing"
      }
    ]
  }
}
```

---

## Endpoints

### 1. Health Check

- **Method & Path:** `GET /api/v1/health`
- **Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Service is healthy",
  "data": {
    "status": "healthy",
    "app_name": "SpatialBioAI API",
    "api_version": "v1",
    "database": "connected"
  }
}
```

---

### 2. Research Projects

#### List Projects
- **Method & Path:** `GET /api/v1/projects`
- **Optional Query Parameters:** `status` (`Active | Completed | In Review | Draft`), `search`, `skip` (default `0`), `limit` (default `50`, max `100`)
- **Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Projects retrieved successfully",
  "data": {
    "items": [
      {
        "id": 1,
        "user_id": 1,
        "project_name": "LUAD Tumor Microenvironment",
        "description": "Immune niche profiling in primary lung adenocarcinoma.",
        "research_objective": "Map CD8+ T-cell infiltration.",
        "tissue_type": "Human Lung Adenocarcinoma",
        "organism": "Homo sapiens",
        "research_context": "NSCLC Stage II",
        "status": "Active",
        "created_at": "2026-12-23T11:30:00Z",
        "updated_at": "2026-12-23T11:30:00Z"
      }
    ],
    "total": 1,
    "skip": 0,
    "limit": 50
  }
}
```

#### Create Project
- **Method & Path:** `POST /api/v1/projects`
- **Request Payload:**

```json
{
  "project_name": "LUAD Tumor Microenvironment",
  "description": "Immune niche profiling in primary lung adenocarcinoma.",
  "research_objective": "Map CD8+ T-cell infiltration.",
  "tissue_type": "Human Lung Adenocarcinoma",
  "organism": "Homo sapiens",
  "research_context": "NSCLC Stage II",
  "status": "Active"
}
```

- **Response (`201 Created`):** `ApiResponse[ProjectRead]`

#### Get Project by ID
- **Method & Path:** `GET /api/v1/projects/{project_id}`
- **Response (`200 OK`):** `ApiResponse[ProjectRead]`
- **Error (`404 Not Found`):** `ErrorResponse` (`code: "NOT_FOUND"`)

#### Update Project
- **Method & Path:** `PUT /api/v1/projects/{project_id}`
- **Request Payload (partial fields supported):**

```json
{
  "project_name": "LUAD Microenvironment Cohort v2",
  "status": "In Review"
}
```

- **Response (`200 OK`):** `ApiResponse[ProjectRead]`

#### Delete Project
- **Method & Path:** `DELETE /api/v1/projects/{project_id}`
- **Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Project deleted successfully",
  "data": {
    "deleted_id": 1
  }
}
```

---

### 3. Datasets

#### Upload Dataset (Multipart Streaming)
- **Method & Path:** `POST /api/v1/datasets/upload` (`Authorization: Bearer <token>`)
- **Form Fields:** `project_id` (int), `tissue_type` (optional str), `organism` (optional str), `file` (`.h5ad`, `.csv`, `.mtx`, `.tif`, `.tiff`)
- **Response (`201 Created`):** `ApiResponse[DatasetUploadData]` containing `dataset` + lightweight `inspection` header summary.

#### List Datasets
- **Method & Path:** `GET /api/v1/datasets`
- **Optional Query Parameters:** `project_id`, `file_format`, `processing_status`, `skip`, `limit`
- **Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Datasets retrieved successfully",
  "data": {
    "items": [
      {
        "id": 1,
        "project_id": 1,
        "dataset_name": "Human_Lung_Visium_HD.h5ad",
        "file_format": ".h5ad",
        "file_size": 1942000000,
        "tissue_type": "Lung Adenocarcinoma",
        "organism": "Homo sapiens",
        "processing_status": "Processed",
        "created_at": "2026-12-23T11:30:00Z"
      }
    ],
    "total": 1,
    "skip": 0,
    "limit": 50
  }
}
```

> **Note:** Internal server filesystem paths (`storage_path`) are intentionally omitted from API responses.

#### Get Dataset by ID
- **Method & Path:** `GET /api/v1/datasets/{dataset_id}`
- **Response (`200 OK`):** `ApiResponse[DatasetRead]`
- **Error (`404 Not Found`):** `ErrorResponse` (`code: "NOT_FOUND"`)

#### Preview / Read Dataset Contents
- **Method & Path:** `GET /api/v1/datasets/{dataset_id}/preview?max_rows=20`
- **Response (`200 OK`):** `ApiResponse[DatasetPreviewData]` (`dataset`, `available_on_disk`, `preview` with streamed columns, rows, cell types, MatrixMarket dimensions, or TIFF width/height).

#### Analyze / Process Dataset
- **Method & Path:** `POST /api/v1/datasets/{dataset_id}/analyze`
- **Response (`200 OK`):** `ApiResponse[DatasetAnalysisData]` (`dataset`, `analysis` containing streamed gene expression stats, cluster percentages, heatmap z-matrix, spatial scatter coordinates, and centroid co-occurrence).

#### Delete Dataset
- **Method & Path:** `DELETE /api/v1/datasets/{dataset_id}`
- **Response (`200 OK`):** `ApiResponse[{ deleted_id: number }]`

---

### 4. Authentication & User Profile

- **Register:** `POST /api/v1/auth/register` (`{ full_name, email, password }`) → returns `TokenData` (`access_token`, `token_type`, `user`)
- **Login:** `POST /api/v1/auth/login` (`{ email, password }`) → returns `TokenData` (`access_token`, `token_type`, `user`)
- **Get Profile:** `GET /api/v1/users/me` (`Authorization: Bearer <token>`) → returns `UserRead`
- **Update Profile:** `PUT /api/v1/users/me` (`Authorization: Bearer <token>`, `{ full_name }`) → returns updated `UserRead`


---

### 5. Scientific Literature Retrieval (Phase 2B)

#### Search & Cache Literature (PubMed + Europe PMC)
- **Method & Path:** `POST /api/v1/literature/search` (`Authorization: Bearer <token>`)
- **Request Payload:**

```json
{
  "query": "tertiary lymphoid structures CD8 lung adenocarcinoma",
  "max_results": 8,
  "sources": ["pubmed", "europepmc"]
}
```

- **Response (`200 OK`):** `ApiResponse[LiteratureSearchData]` (`publications`, `source_counts`, `warnings`, `used_cache_fallback`).

#### List Cached Publications
- **Method & Path:** `GET /api/v1/literature` (`Authorization: Bearer <token>`)
- **Optional Query Parameters:** `search`, `skip`, `limit`
- **Response (`200 OK`):** `ApiResponse[PublicationListData]`

#### Get Publication by ID
- **Method & Path:** `GET /api/v1/literature/{publication_id}` (`Authorization: Bearer <token>`)
- **Response (`200 OK`):** `ApiResponse[PublicationRead]`

---

### 6. Scientific RAG Pipeline (SQLite FTS5 + BM25)

- **Method & Path:** `POST /api/v1/rag/query` (`Authorization: Bearer <token>`)
- **Request Payload:**

```json
{
  "project_id": 1,
  "research_question": "How do TLS and CXCL13+ CD8+ T cell neighborhoods relate to TGF-beta signaling?",
  "tissue_type": "Lung",
  "organism": "Human",
  "disease_context": "Adenocarcinoma",
  "cell_types": ["CD8+ T cell", "macrophage"],
  "maximum_publications": 8,
  "fetch_external": true
}
```

- **Response (`200 OK`):** `ApiResponse[RAGQueryData]` (`query_id`, `retrieved_publications`, `evidence_chunks`, `relevance_scores`, `source_references`, `grounded_summary`, `used_llm`, `used_cache_fallback`, `warnings`).

---

### 7. LangGraph Multi-Agent Workflow

#### Execute Sequential 8-Agent Workflow
- **Method & Path:** `POST /api/v1/agents/run` (`Authorization: Bearer <token>`)
- **Request Payload:**

```json
{
  "project_id": 1,
  "research_question": "Analyze TLS CD8+ T cell spatial neighborhoods and pathway evidence in lung adenocarcinoma.",
  "dataset_id": null,
  "research_context": {
    "tissue_type": "Lung",
    "organism": "Human",
    "disease_context": "Adenocarcinoma",
    "cell_types": ["CD8+ T cell"]
  },
  "max_publications": 8
}
```

- **Response (`201 Created`):** `ApiResponse[AgentRunExecutionData]` containing:
  - `run` (`AgentRunRead`)
  - `query_id`
  - `research_summary` (synthesis output, supporting/conflicting/indirect counts, limitations, uncertainty notes, verified references)
  - `citation_report` (`citation_validity_rate`, `evidence_coverage`, `unsupported_claim_rate`, `rejected_citations_count`)
  - `execution_logs` & `warnings`

#### List Agent Runs / Get Run / Agent Outputs / Evidence Records
- `GET /api/v1/agents/runs?project_id=1&limit=25` -> `ApiResponse[list[AgentRunRead]]`
- `GET /api/v1/agents/runs/{run_id}` -> `ApiResponse[AgentRunRead]`
- `GET /api/v1/agents/runs/{run_id}/outputs` -> `ApiResponse[list[AgentOutputRead]]`
- `GET /api/v1/agents/runs/{run_id}/evidence` -> `ApiResponse[list[EvidenceRecordRead]]`

---

### 8. Persisted Research Results

- `GET /api/v1/research/{query_id}/summary` -> `ApiResponse[dict]` (`summary`, `citation_validation`, `status`)
- `GET /api/v1/research/{query_id}/references` -> `ApiResponse[list[PublicationRead]]`
