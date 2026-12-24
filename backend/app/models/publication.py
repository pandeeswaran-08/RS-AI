from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Publication(Base):
    """Cached peer-reviewed scientific publication retrieved from PubMed / Europe PMC."""

    __tablename__ = "publications"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    pmid: Mapped[str | None] = mapped_column(String(32), unique=True, index=True, nullable=True)
    doi: Mapped[str | None] = mapped_column(String(160), unique=True, index=True, nullable=True)
    title: Mapped[str] = mapped_column(String(500), index=True, nullable=False)
    normalized_title: Mapped[str] = mapped_column(
        String(500), index=True, default="", nullable=False
    )
    authors: Mapped[str] = mapped_column(Text, default="", nullable=False)
    abstract: Mapped[str] = mapped_column(Text, default="", nullable=False)
    journal: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    publication_year: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    publication_date: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    source: Mapped[str] = mapped_column(String(64), default="PubMed", index=True, nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    tissue_tags: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    organism_tags: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    cell_type_tags: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    is_open_access: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )

    chunks = relationship(
        "DocumentChunk",
        back_populates="publication",
        cascade="all, delete-orphan",
    )
    evidence_records = relationship(
        "EvidenceRecord",
        back_populates="publication",
        cascade="all, delete-orphan",
    )


class DocumentChunk(Base):
    """Chunked abstract/document segment indexed in SQLite FTS5 for BM25 retrieval."""

    __tablename__ = "document_chunks"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    publication_id: Mapped[int] = mapped_column(
        ForeignKey("publications.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    chunk_text: Mapped[str] = mapped_column(Text, nullable=False)
    token_or_character_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    publication = relationship("Publication", back_populates="chunks")
    evidence_records = relationship(
        "EvidenceRecord",
        back_populates="chunk",
        cascade="all, delete-orphan",
    )
