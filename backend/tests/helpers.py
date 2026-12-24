from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.database.connection import create_db_engine, get_db, init_db
from app.main import create_app


def create_isolated_test_app(
    tmp_path: Path,
    *,
    db_name: str = "test_spatialbioai.db",
    max_upload_bytes: int = 10 * 1024 * 1024,
):
    """Build an isolated FastAPI app backed by a temporary SQLite database and upload dir."""
    db_file = tmp_path / db_name
    upload_dir = tmp_path / "uploads"
    db_url = f"sqlite:///{db_file.as_posix()}"

    test_engine = create_db_engine(db_url)
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine,
        class_=Session,
    )
    init_db(test_engine)

    test_settings = Settings(
        _env_file=None,
        ENVIRONMENT="test",
        DATABASE_URL=db_url,
        UPLOAD_DIR=str(upload_dir),
        MAX_UPLOAD_BYTES=max_upload_bytes,
        SECRET_KEY="test-jwt-secret-key-for-spatialbioai",
        ENABLE_LLM=False,
        ENABLE_SEMANTIC_EMBEDDINGS=False,
    )

    test_app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    test_app.dependency_overrides[get_db] = override_get_db
    test_app.dependency_overrides[get_settings] = lambda: test_settings
    return test_app, test_engine, TestingSessionLocal, db_file, upload_dir


def register_and_auth_headers(
    client: TestClient,
    *,
    full_name: str = "Dr. Elena Rostova",
    email: str = "elena@spatialbio.org",
    password: str = "SecurePass!2026",
) -> tuple[dict[str, str], dict]:
    """Register a test user and return (Authorization headers, user payload)."""
    resp = client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": password},
    )
    assert resp.status_code == 201
    token_data = resp.json()["data"]
    headers = {"Authorization": f"Bearer {token_data['access_token']}"}
    return headers, token_data["user"]
