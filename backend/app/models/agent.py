from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class AgentRun(Base):
    """Multi-agent LangGraph orchestration run record for a research project."""

    __tablename__ = "agent_runs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("research_projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    research_query_id: Mapped[int | None] = mapped_column(
        ForeignKey("research_queries.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    dataset_id: Mapped[int | None] = mapped_column(
        ForeignKey("datasets.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    status: Mapped[str] = mapped_column(String(32), index=True, default="Queued", nullable=False)
    current_agent: Mapped[str | None] = mapped_column(String(120), nullable=True)
    execution_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project = relationship("ResearchProject", back_populates="agent_runs")
    research_query = relationship("ResearchQuery", back_populates="agent_runs")
    outputs = relationship(
        "AgentOutput",
        back_populates="agent_run",
        cascade="all, delete-orphan",
    )
    evidence_records = relationship(
        "EvidenceRecord",
        back_populates="agent_run",
        cascade="all, delete-orphan",
    )


class AgentOutput(Base):
    """Individual agent step output produced during an AgentRun."""

    __tablename__ = "agent_outputs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    agent_run_id: Mapped[int] = mapped_column(
        ForeignKey("agent_runs.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    agent_name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    output_type: Mapped[str] = mapped_column(String(64), default="json", nullable=False)
    output_content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    output_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    execution_status: Mapped[str] = mapped_column(
        String(32), default="Completed", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utc_now, nullable=False
    )

    agent_run = relationship("AgentRun", back_populates="outputs")
