from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ResearchReport(Base):
    """Generated research report record linked to a project."""

    __tablename__ = "research_reports"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("research_projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    report_title: Mapped[str] = mapped_column(String(300), index=True, nullable=False)
    report_status: Mapped[str] = mapped_column(
        String(32), index=True, default="Draft", nullable=False
    )
    dataset_name: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    author: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    citation_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sections_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    storage_path: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )

    project = relationship("ResearchProject", back_populates="reports")
