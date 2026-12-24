from pathlib import Path

from fastapi.testclient import TestClient

from app.core.security import hash_password, verify_password
from tests.helpers import create_isolated_test_app, register_and_auth_headers


def test_app_initialization_and_docs(tmp_path: Path) -> None:
    """FastAPI application initializes cleanly with Swagger, ReDoc, and restricted CORS."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_health.db"
    )
    try:
        with TestClient(test_app) as client:
            assert test_app.title == "SpatialBioAI API"
            root_resp = client.get("/")
            assert root_resp.status_code == 200
            assert root_resp.json()["success"] is True
            assert root_resp.json()["data"]["docs_url"] == "/docs"
            assert client.get("/docs").status_code == 200
            assert client.get("/redoc").status_code == 200
            openapi = client.get("/openapi.json")
            assert openapi.status_code == 200
            assert openapi.json()["info"]["title"] == "SpatialBioAI API"

            cors_ok = client.options(
                "/api/v1/health",
                headers={
                    "Origin": "http://localhost:5173",
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert cors_ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

            cors_blocked = client.options(
                "/api/v1/health",
                headers={
                    "Origin": "https://untrusted.example.com",
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert "access-control-allow-origin" not in cors_blocked.headers
    finally:
        test_engine.dispose()


def test_health_endpoint(tmp_path: Path) -> None:
    """Health endpoint returns structured status and verified SQLite connectivity."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_health_ep.db"
    )
    try:
        with TestClient(test_app) as client:
            resp = client.get("/api/v1/health")
            assert resp.status_code == 200
            body = resp.json()
            assert body["success"] is True
            assert body["data"]["status"] == "healthy"
            assert body["data"]["app_name"] == "SpatialBioAI API"
            assert body["data"]["api_version"] == "v1"
            assert body["data"]["database"] == "connected"
    finally:
        test_engine.dispose()


def test_password_hashing_and_protected_user_route(tmp_path: Path) -> None:
    """Password hashing works and /users/me requires a valid Bearer JWT."""
    hashed = hash_password("StrongTestPassword!42")
    assert hashed != "StrongTestPassword!42"
    assert verify_password("StrongTestPassword!42", hashed) is True
    assert verify_password("wrong", hashed) is False

    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_users_me.db"
    )
    try:
        with TestClient(test_app) as client:
            unauth = client.get("/api/v1/users/me")
            assert unauth.status_code == 401

            headers, _user = register_and_auth_headers(client)
            me_resp = client.get("/api/v1/users/me", headers=headers)
            assert me_resp.status_code == 200
            user_data = me_resp.json()["data"]
            assert "password_hash" not in user_data
            assert user_data["email"] == "elena@spatialbio.org"
    finally:
        test_engine.dispose()
