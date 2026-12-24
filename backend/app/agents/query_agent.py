import re

from app.agents.state import AgentGraphState, SearchPlan

_GENE_RE = re.compile(r"\b[A-Z][A-Z0-9-]{1,9}\b")
_GENE_STOP = {
    "CD", "RNA", "DNA", "RAG", "LLM", "API", "Spatial", "TLS", "TME",
    "THE", "AND", "FOR", "WITH", "HOW", "WHAT", "DOES", "ARE", "IN",
}
_TISSUE_VOCAB = (
    "lung adenocarcinoma", "lung", "brain cortex", "cortex", "brain",
    "pancreas", "pancreatic", "breast", "liver", "hepatic", "colon",
    "colorectal", "melanoma", "skin", "kidney", "renal", "tumor", "stroma",
)
_ORGANISM_VOCAB = (
    "homo sapiens", "human", "mus musculus", "mouse", "mice", "murine", "rat",
)
_CELL_VOCAB = (
    "cd8+ t cell", "cd8+ t cells", "cd4+ t cell", "t cell", "t cells",
    "b cell", "b cells", "macrophage", "macrophages", "fibroblast",
    "fibroblasts", "caf", "epithelial", "endothelial", "neuron", "neurons",
    "myeloid", "dendritic", "nk cell",
)
_DISEASE_VOCAB = (
    "adenocarcinoma", "carcinoma", "cancer", "melanoma", "fibrosis",
    "inflammation", "luad", "pdac", "tnbc", "neoplasia",
)


def run_query_agent(state: AgentGraphState) -> dict:
    """
    Agent 1 – Research Query Agent:
    Extracts biological entities, tissue, organism, disease context, and cell types
    to form structured PubMed / Europe PMC search queries.
    """
    question = str(state.get("research_question", "")).strip()
    ctx = dict(state.get("research_context") or {})
    lower_q = question.lower()

    # Extract candidate gene symbols / proteins (uppercase tokens present in question)
    raw_genes = [
        tok for tok in _GENE_RE.findall(question)
        if tok not in _GENE_STOP and not tok.isdigit()
    ]

    tissue = str(ctx.get("tissue_type") or "").strip()
    if not tissue:
        tissue = next((t for t in _TISSUE_VOCAB if t in lower_q), "")

    organism = str(ctx.get("organism") or "").strip()
    if not organism:
        organism = next((o for o in _ORGANISM_VOCAB if o in lower_q), "")

    disease = str(ctx.get("disease_context") or "").strip()
    if not disease:
        disease = next((d for d in _DISEASE_VOCAB if d in lower_q), "")

    ctx_cells = [str(c).strip() for c in (ctx.get("cell_types") or []) if str(c).strip()]
    q_cells = [c for c in _CELL_VOCAB if c in lower_q]
    cell_types = list(dict.fromkeys([*ctx_cells, *q_cells]))

    entities = list(dict.fromkeys([*raw_genes, *cell_types]))

    # Build crisp focused primary query + broader fallback queries
    primary_terms = [question]
    if tissue and tissue.lower() not in lower_q:
        primary_terms.append(tissue)
    if disease and disease.lower() not in lower_q:
        primary_terms.append(disease)
    primary_query = " ".join(primary_terms).strip()

    fallback_queries: list[str] = []
    if entities or tissue:
        compact = " ".join([*entities[:3], tissue, "spatial transcriptomics"]).strip()
        if compact and compact != primary_query:
            fallback_queries.append(compact)
    if tissue or disease:
        broad = " ".join([tissue, disease, "microenvironment"]).strip()
        if broad and broad != primary_query:
            fallback_queries.append(broad)

    plan = SearchPlan(
        original_question=question,
        biological_entities=entities,
        tissue_type=tissue,
        organism=organism,
        disease_context=disease,
        cell_types=cell_types,
        primary_query=primary_query,
        fallback_queries=fallback_queries,
    )

    outputs = list(state.get("agent_outputs") or [])
    outputs.append(
        {
            "agent_name": "Research Query Agent",
            "execution_status": "Completed",
            "data": plan.model_dump(),
        }
    )
    logs = list(state.get("execution_logs") or [])
    logs.append(
        f"[Research Query Agent] Extracted {len(entities)} entities; primary query prepared."
    )

    return {
        "current_agent": "Research Query Agent",
        "search_plan": plan.model_dump(),
        "agent_outputs": outputs,
        "execution_logs": logs,
    }
