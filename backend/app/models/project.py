from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ResearchProject(Base):
    """Spatial transcriptomics research study owned by a researcher."""

    __tablename__ = "research_projects"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    project_name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    research_objective: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tissue_type: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    organism: Mapped[str] = mapped_column(String(120), default="Homo sapiens", nullable=False)
    research_context: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(32), index=True, default="Active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False
    )

    owner = relationship("User", back_populates="projects")
    datasets = relationship(
        "Dataset",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    analysis_jobs = relationship(
        "AnalysisJob",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    agent_runs = relationship(
        "AgentRun",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    reports = relationship(
        "ResearchReport",
        back_populates="project",
        cascade="all, delete-orphan",
    )
    research_queries = relationship(
        "ResearchQuery",
        back_populates="project",
        cascade="all, delete-orphan",
    )
