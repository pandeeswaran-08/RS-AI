import re

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def chunk_text(
    text: str,
    *,
    chunk_size: int = 650,
    overlap: int = 100,
) -> list[str]:
    """
    Split scientific text into overlapping sentence-aware chunks.
    Keeps memory minimal by operating purely on standard Python strings.
    """
    cleaned = " ".join(text.split()).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    sentences = _SENTENCE_SPLIT_RE.split(cleaned)
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue

        # Handle unusually long single sentence cleanly
        if len(sentence) > chunk_size:
            if current:
                chunks.append(current)
                current = ""
            start = 0
            step = max(1, chunk_size - overlap)
            while start < len(sentence):
                chunks.append(sentence[start : start + chunk_size].strip())
                start += step
            continue

        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= chunk_size:
            current = candidate
        else:
            chunks.append(current)
            tail = current[-overlap:].strip() if overlap > 0 else ""
            # Avoid partial leading fragments where overlap starts mid-word
            if tail and " " in tail:
                tail = tail.split(" ", 1)[1]
            current = f"{tail} {sentence}".strip() if tail and len(f"{tail} {sentence}") <= chunk_size else sentence

    if current:
        chunks.append(current)

    return chunks
