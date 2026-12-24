from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from app.database.connection import check_db_connection
from tests.helpers import create_isolated_test_app, register_and_auth_headers


def test_database_initialization_and_connection(tmp_path: Path) -> None:
    """SQLite file initializes, creates all tables, and enables foreign keys."""
    _app, test_engine, TestingSessionLocal, db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_db_init.db"
    )
    try:
        assert db_file.exists()

        inspector = inspect(test_engine)
        tables = set(inspector.get_table_names())
        expected_tables = {
            "users",
            "research_projects",
            "datasets",
            "analysis_jobs",
            "agent_runs",
            "agent_outputs",
            "publications",
            "research_reports",
        }
        assert expected_tables.issubset(tables)

        with TestingSessionLocal() as db:
            assert check_db_connection(db) is True
            fk_enabled = db.execute(text("PRAGMA foreign_keys;")).scalar()
            assert fk_enabled == 1
    finally:
        test_engine.dispose()


def test_project_crud_lifecycle(tmp_path: Path) -> None:
    """Full authenticated SQLite-backed Project Create, Read, Update, and Delete."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_project_crud.db"
    )
    try:
        with TestClient(test_app) as client:
            headers, _user = register_and_auth_headers(client)

            create_payload = {
                "project_name": "LUAD Tumor Microenvironment",
                "description": "Immune niche profiling in primary lung adenocarcinoma.",
                "research_objective": "Map CD8+ T-cell infiltration relative to stromal borders.",
                "tissue_type": "Human Lung Adenocarcinoma",
                "organism": "Homo sapiens",
                "research_context": "NSCLC Stage II",
                "status": "Active",
            }
            create_resp = client.post("/api/v1/projects", json=create_payload, headers=headers)
            assert create_resp.status_code == 201
            created_body = create_resp.json()
            assert created_body["success"] is True
            project = created_body["data"]
            project_id = project["id"]
            assert project["project_name"] == create_payload["project_name"]

            list_resp = client.get("/api/v1/projects", headers=headers)
            assert list_resp.status_code == 200
            list_data = list_resp.json()["data"]
            assert list_data["total"] == 1
            assert list_data["items"][0]["id"] == project_id

            get_resp = client.get(f"/api/v1/projects/{project_id}", headers=headers)
            assert get_resp.status_code == 200
            assert get_resp.json()["data"]["project_name"] == "LUAD Tumor Microenvironment"

            update_resp = client.put(
                f"/api/v1/projects/{project_id}",
                json={
                    "project_name": "LUAD Microenvironment Cohort v2",
                    "status": "In Review",
                },
                headers=headers,
            )
            assert update_resp.status_code == 200
            updated = update_resp.json()["data"]
            assert updated["project_name"] == "LUAD Microenvironment Cohort v2"
            assert updated["status"] == "In Review"

            delete_resp = client.delete(f"/api/v1/projects/{project_id}", headers=headers)
            assert delete_resp.status_code == 200
            assert delete_resp.json()["data"]["deleted_id"] == project_id

            after_delete = client.get(f"/api/v1/projects/{project_id}", headers=headers)
            assert after_delete.status_code == 404
    finally:
        test_engine.dispose()


def test_invalid_validation_and_nonexistent_project(tmp_path: Path) -> None:
    """Validation errors return 422 and missing resources return structured 404."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_project_errors.db"
    )
    try:
        with TestClient(test_app) as client:
            headers, _user = register_and_auth_headers(client)

            invalid_resp = client.post(
                "/api/v1/projects",
                json={"project_name": "A", "status": "InvalidStatus"},
                headers=headers,
            )
            assert invalid_resp.status_code == 422
            invalid_body = invalid_resp.json()
            assert invalid_body["success"] is False
            assert invalid_body["error"]["code"] == "VALIDATION_ERROR"

            for method in (client.get, client.delete):
                resp = method("/api/v1/projects/999999", headers=headers)
                assert resp.status_code == 404
                assert resp.json()["error"]["code"] == "NOT_FOUND"

            put_missing = client.put(
                "/api/v1/projects/999999",
                json={"project_name": "Ghost Cohort"},
                headers=headers,
            )
            assert put_missing.status_code == 404
            assert put_missing.json()["error"]["code"] == "NOT_FOUND"
    finally:
        test_engine.dispose()
