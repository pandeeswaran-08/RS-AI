from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.publication import DocumentChunk, Publication


def remove_publication_from_fts(db: Session, *, publication_id: int) -> None:
    """Safely remove all FTS5 index entries belonging to a publication."""
    db.execute(
        text("DELETE FROM document_chunks_fts WHERE publication_id = :pid"),
        {"pid": publication_id},
    )
    db.commit()


def index_publication_in_fts(
    db: Session,
    *,
    publication: Publication,
    chunks: list[DocumentChunk],
    commit: bool = True,
) -> None:
    """
    Replace FTS5 entries for a publication and batch-insert chunk rows cleanly.
    Supports deferred commit so multi-paper batches execute in a single SQLite transaction.
    """
    db.execute(
        text("DELETE FROM document_chunks_fts WHERE publication_id = :pid"),
        {"pid": publication.id},
    )

    if chunks:
        rows = [
            {
                "chunk_id": chunk.id,
                "publication_id": publication.id,
                "title": publication.title,
                "chunk_text": chunk.chunk_text,
                "tissue_tags": publication.tissue_tags,
                "organism_tags": publication.organism_tags,
                "cell_type_tags": publication.cell_type_tags,
            }
            for chunk in chunks
        ]
        db.execute(
            text(
                """
                INSERT INTO document_chunks_fts
                (chunk_id, publication_id, title, chunk_text, tissue_tags, organism_tags, cell_type_tags)
                VALUES (:chunk_id, :publication_id, :title, :chunk_text, :tissue_tags, :organism_tags, :cell_type_tags)
                """
            ),
            rows,
        )

    if commit:
        db.commit()
