from collections.abc import Generator
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.logging import get_logger
from app.database.base import Base

logger = get_logger(__name__)

_FTS5_SCHEMA_SQL = """
CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
    chunk_id UNINDEXED,
    publication_id UNINDEXED,
    title,
    chunk_text,
    tissue_tags,
    organism_tags,
    cell_type_tags,
    tokenize = 'porter unicode61'
);
"""

# Safe additive column migrations for existing Phase 2/3 SQLite files
_ADDITIVE_MIGRATIONS: list[tuple[str, str, str]] = [
    ("publications", "pmid", "VARCHAR(32)"),
    ("publications", "normalized_title", "VARCHAR(500) NOT NULL DEFAULT ''"),
    ("publications", "publication_date", "VARCHAR(32) NOT NULL DEFAULT ''"),
    ("publications", "source", "VARCHAR(64) NOT NULL DEFAULT 'PubMed'"),
    ("publications", "tissue_tags", "VARCHAR(255) NOT NULL DEFAULT ''"),
    ("publications", "organism_tags", "VARCHAR(255) NOT NULL DEFAULT ''"),
    ("publications", "cell_type_tags", "VARCHAR(255) NOT NULL DEFAULT ''"),
    ("publications", "is_open_access", "BOOLEAN NOT NULL DEFAULT 0"),
    ("publications", "created_at", "DATETIME"),
    ("agent_runs", "research_query_id", "INTEGER"),
    ("agent_runs", "dataset_id", "INTEGER"),
    ("agent_runs", "error_message", "TEXT"),
    ("agent_runs", "started_at", "DATETIME"),
    ("agent_outputs", "output_json", "TEXT NOT NULL DEFAULT '{}'"),
    ("agent_outputs", "execution_status", "VARCHAR(32) NOT NULL DEFAULT 'Completed'"),
    ("research_reports", "dataset_name", "VARCHAR(255) NOT NULL DEFAULT ''"),
    ("research_reports", "author", "VARCHAR(200) NOT NULL DEFAULT ''"),
    ("research_reports", "word_count", "INTEGER NOT NULL DEFAULT 0"),
    ("research_reports", "citation_count", "INTEGER NOT NULL DEFAULT 0"),
    ("research_reports", "sections_json", "TEXT NOT NULL DEFAULT '[]'"),
]


def _prepare_sqlite_directory(database_url: str) -> None:
    """Ensure the parent folder exists for local SQLite file URLs on Windows/POSIX."""
    if not database_url.startswith("sqlite:///"):
        return
    raw_path = database_url.removeprefix("sqlite:///")
    if not raw_path or raw_path == ":memory:":
        return
    db_file = Path(raw_path)
    if db_file.parent and not db_file.parent.exists():
        db_file.parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(database_url: str, echo: bool = False) -> Engine:
    """Create a lightweight SQLAlchemy engine configured for local SQLite."""
    _prepare_sqlite_directory(database_url)
    is_sqlite = database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False, "timeout": 15} if is_sqlite else {}

    db_engine = create_engine(
        database_url,
        echo=echo,
        connect_args=connect_args,
        pool_pre_ping=True,
    )

    if is_sqlite:
        @event.listens_for(db_engine, "connect")
        def _configure_sqlite_pragmas(dbapi_conn, _connection_record) -> None:
            cursor = dbapi_conn.cursor()
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.execute("PRAGMA journal_mode=WAL;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
            cursor.close()

    return db_engine


settings = get_settings()
engine = create_db_engine(settings.DATABASE_URL, echo=settings.DEBUG)
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    class_=Session,
)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency providing a scoped synchronous SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _apply_additive_sqlite_migrations(active_engine: Engine) -> None:
    """Safely add newly introduced columns on pre-existing Phase 2 SQLite databases."""
    with active_engine.begin() as conn:
        for table, column, col_def in _ADDITIVE_MIGRATIONS:
            existing_cols = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
            }
            if existing_cols and column not in existing_cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}"))

        conn.execute(text(_FTS5_SCHEMA_SQL))


def init_db(target_engine: Engine | None = None) -> None:
    """Import all models, initialize SQLite tables, and ensure FTS5 index exists."""
    import app.models  # noqa: F401

    active_engine = target_engine or engine
    Base.metadata.create_all(bind=active_engine)
    _apply_additive_sqlite_migrations(active_engine)
    logger.info("SQLite database tables and FTS5 index verified and initialized.")


def check_db_connection(db: Session) -> bool:
    """Execute a lightweight query to verify SQLite connectivity."""
    try:
        db.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.error("Database connectivity check failed: %s", exc)
        return False
