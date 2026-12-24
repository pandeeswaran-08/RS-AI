from datetime import datetime, timezone

from sqlalchemy import BigInteger, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Dataset(Base):
    """Registered spatial transcriptomics or histology dataset metadata."""

    __tablename__ = "datasets"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("research_projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    dataset_name: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    file_format: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    storage_path: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    tissue_type: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    organism: Mapped[str] = mapped_column(String(120), default="Homo sapiens", nullable=False)
    processing_status: Mapped[str] = mapped_column(
        String(32), index=True, default="Queued", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )

    project = relationship("ResearchProject", back_populates="datasets")
    analysis_jobs = relationship("AnalysisJob", back_populates="dataset")
