from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import create_access_token, decode_access_token
from tests.helpers import create_isolated_test_app, register_and_auth_headers


def test_jwt_token_roundtrip() -> None:
    """JWT creation and decoding preserves subject and custom claims."""
    cfg = Settings(ENVIRONMENT="test", SECRET_KEY="unit-test-secret-key-spatialbioai")
    token = create_access_token(subject=42, settings=cfg, extra_claims={"role": "researcher"})
    decoded = decode_access_token(token, settings=cfg)
    assert decoded["sub"] == "42"
    assert decoded["role"] == "researcher"


def test_project_search_filter_and_pagination(tmp_path: Path) -> None:
    """Projects endpoint supports status filter, text search, and skip/limit pagination."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_api_flows.db"
    )
    try:
        with TestClient(test_app) as client:
            headers, _user = register_and_auth_headers(client)

            samples = [
                {"project_name": "LUAD Niche Atlas", "tissue_type": "Lung", "status": "Active"},
                {"project_name": "Cortex Laminar Map", "tissue_type": "Brain", "status": "Completed"},
                {"project_name": "PDAC Stroma Study", "tissue_type": "Pancreas", "status": "Active"},
            ]
            for item in samples:
                r = client.post("/api/v1/projects", json=item, headers=headers)
                assert r.status_code == 201

            active_res = client.get("/api/v1/projects?status=Active", headers=headers)
            assert active_res.status_code == 200
            assert active_res.json()["data"]["total"] == 2

            search_res = client.get("/api/v1/projects?search=Cortex", headers=headers)
            assert search_res.status_code == 200
            assert search_res.json()["data"]["total"] == 1
            assert search_res.json()["data"]["items"][0]["tissue_type"] == "Brain"

            page_res = client.get("/api/v1/projects?skip=1&limit=1", headers=headers)
            assert page_res.status_code == 200
            page_data = page_res.json()["data"]
            assert page_data["total"] == 3
            assert len(page_data["items"]) == 1
    finally:
        test_engine.dispose()


def test_project_delete_cascades_datasets(tmp_path: Path) -> None:
    """Deleting a project cascades cleanly to linked uploaded datasets."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_cascade.db"
    )
    try:
        with TestClient(test_app) as client:
            headers, _user = register_and_auth_headers(client)
            proj = client.post(
                "/api/v1/projects",
                json={"project_name": "Cascade Cohort", "tissue_type": "Liver"},
                headers=headers,
            ).json()["data"]

            csv_bytes = b"spot_id,EPCAM,COL1A1\nspot_1,4.2,1.1\nspot_2,3.8,2.4\n"
            up_res = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"]), "tissue_type": "Liver", "organism": "Mus musculus"},
                files={"file": ("liver_counts.csv", csv_bytes, "text/csv")},
            )
            assert up_res.status_code == 201
            assert client.get("/api/v1/datasets", headers=headers).json()["data"]["total"] == 1

            del_res = client.delete(f"/api/v1/projects/{proj['id']}", headers=headers)
            assert del_res.status_code == 200
            assert client.get("/api/v1/datasets", headers=headers).json()["data"]["total"] == 0
    finally:
        test_engine.dispose()


def test_method_not_allowed_returns_structured_error(tmp_path: Path) -> None:
    """Unsupported HTTP methods return structured JSON without leaking tracebacks."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_405.db"
    )
    try:
        with TestClient(test_app) as client:
            resp = client.post("/api/v1/health")
            assert resp.status_code == 405
            body = resp.json()
            assert body["success"] is False
            assert body["error"]["code"] == "METHOD_NOT_ALLOWED"
    finally:
        test_engine.dispose()
