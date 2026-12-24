from dataclasses import dataclass


@dataclass
class EvaluationMetrics:
    """Computed RAG retrieval and citation grounding metrics."""

    precision_at_k: float
    recall_at_k: float | None
    citation_validity_rate: float
    evidence_coverage: float
    unsupported_claim_rate: float
    k: int


def precision_at_k(retrieved_ids: list[int], relevant_ids: set[int], k: int) -> float:
    """Fraction of top-K retrieved items that are in the ground-truth relevant set."""
    if k <= 0 or not retrieved_ids:
        return 0.0
    top = retrieved_ids[:k]
    hits = sum(1 for item in top if item in relevant_ids)
    return round(hits / len(top), 4)


def recall_at_k(retrieved_ids: list[int], relevant_ids: set[int], k: int) -> float | None:
    """Fraction of ground-truth relevant items present in top-K results."""
    if not relevant_ids:
        return None
    if k <= 0:
        return 0.0
    top = set(retrieved_ids[:k])
    hits = len(top.intersection(relevant_ids))
    return round(hits / len(relevant_ids), 4)


def compute_citation_validity_rate(
    cited_publication_ids: list[int],
    retrieved_publication_ids: set[int],
) -> float:
    """Share of cited publication IDs that exist in the actual retrieved set."""
    if not cited_publication_ids:
        return 1.0
    valid = sum(1 for pid in cited_publication_ids if pid in retrieved_publication_ids)
    return round(valid / len(cited_publication_ids), 4)


def evaluate_claims_and_retrieval(
    *,
    retrieved_pub_ids: list[int],
    expected_relevant_ids: set[int] | None,
    claims: list[dict],
    cited_pub_ids: list[int],
    k: int = 5,
) -> EvaluationMetrics:
    """
    Evaluate real retrieval & claim grounding metrics without fabricating scores.
    Each claim dict expects: {'evidence_type': str, 'publication_id': int | None}.
    """
    prec = (
        precision_at_k(retrieved_pub_ids, expected_relevant_ids, k)
        if expected_relevant_ids is not None
        else 0.0
    )
    rec = (
        recall_at_k(retrieved_pub_ids, expected_relevant_ids, k)
        if expected_relevant_ids is not None
        else None
    )
    citation_rate = compute_citation_validity_rate(
        cited_pub_ids, set(retrieved_pub_ids)
    )

    if not claims:
        return EvaluationMetrics(
            precision_at_k=prec,
            recall_at_k=rec,
            citation_validity_rate=citation_rate,
            evidence_coverage=0.0,
            unsupported_claim_rate=0.0,
            k=k,
        )

    supported_or_grounded = sum(
        1
        for c in claims
        if c.get("publication_id") in set(retrieved_pub_ids)
        and c.get("evidence_type") in ("Supporting", "Conflicting", "Indirect")
    )
    unsupported = sum(
        1
        for c in claims
        if c.get("evidence_type") == "Insufficient"
        or c.get("publication_id") not in set(retrieved_pub_ids)
    )

    total = len(claims)
    return EvaluationMetrics(
        precision_at_k=prec,
        recall_at_k=rec,
        citation_validity_rate=citation_rate,
        evidence_coverage=round(supported_or_grounded / total, 4),
        unsupported_claim_rate=round(unsupported / total, 4),
        k=k,
    )
