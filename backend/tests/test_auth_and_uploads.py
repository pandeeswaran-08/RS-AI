from pathlib import Path

from fastapi.testclient import TestClient

from tests.helpers import create_isolated_test_app, register_and_auth_headers


def test_auth_register_login_and_user_isolation(tmp_path: Path) -> None:
    """Users can register, login, update profile, and cannot access another user's data."""
    test_app, test_engine, _SessionLocal, _db_file, _upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_auth.db"
    )
    try:
        with TestClient(test_app) as client:
            headers_a, _user_a = register_and_auth_headers(
                client, email="alice@spatialbio.org", password="PasswordA!23"
            )

            # Duplicate email rejected
            dup = client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Duplicate",
                    "email": "ALICE@spatialbio.org",
                    "password": "PasswordA!23",
                },
            )
            assert dup.status_code == 409
            assert dup.json()["error"]["code"] == "CONFLICT"

            # Wrong password fails
            bad_login = client.post(
                "/api/v1/auth/login",
                json={"email": "alice@spatialbio.org", "password": "WrongPassword"},
            )
            assert bad_login.status_code == 401

            # Correct login succeeds
            ok_login = client.post(
                "/api/v1/auth/login",
                json={"email": "alice@spatialbio.org", "password": "PasswordA!23"},
            )
            assert ok_login.status_code == 200
            assert "access_token" in ok_login.json()["data"]

            # Update user profile
            upd_me = client.put(
                "/api/v1/users/me",
                headers=headers_a,
                json={"full_name": "Dr. Alice Chen"},
            )
            assert upd_me.status_code == 200
            assert upd_me.json()["data"]["full_name"] == "Dr. Alice Chen"

            # Alice creates a project
            proj = client.post(
                "/api/v1/projects",
                headers=headers_a,
                json={"project_name": "Alice Private Study", "tissue_type": "Colon"},
            ).json()["data"]

            # Bob registers separately and cannot read/delete Alice's project
            headers_b, _user_b = register_and_auth_headers(
                client,
                full_name="Dr. Bob",
                email="bob@spatialbio.org",
                password="PasswordB!23",
            )
            assert client.get(f"/api/v1/projects/{proj['id']}", headers=headers_b).status_code == 404
            assert client.delete(f"/api/v1/projects/{proj['id']}", headers=headers_b).status_code == 404
    finally:
        test_engine.dispose()


def test_dataset_streaming_upload_validation_and_delete(tmp_path: Path) -> None:
    """Multipart upload streams cleanly, inspects headers, rejects bad files, and deletes safely."""
    test_app, test_engine, _SessionLocal, _db_file, upload_dir = create_isolated_test_app(
        tmp_path, db_name="test_uploads.db", max_upload_bytes=1024 * 64
    )
    try:
        with TestClient(test_app) as client:
            headers, _user = register_and_auth_headers(client)
            proj = client.post(
                "/api/v1/projects",
                headers=headers,
                json={"project_name": "Spatial Upload Cohort", "tissue_type": "Human Lung"},
            ).json()["data"]

            # 1. Valid MatrixMarket (.mtx) upload parses dimensions
            mtx_bytes = b"%%MatrixMarket matrix coordinate integer general\n%\n1200 500 8450\n1 1 3\n"
            mtx_res = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"]), "tissue_type": "Lung", "organism": "Homo sapiens"},
                files={"file": ("cohort_matrix.mtx", mtx_bytes, "text/plain")},
            )
            assert mtx_res.status_code == 201
            mtx_data = mtx_res.json()["data"]
            assert mtx_data["dataset"]["file_format"] == ".mtx"
            assert mtx_data["dataset"]["processing_status"] == "Processed"
            assert "storage_path" not in mtx_data["dataset"]
            assert mtx_data["inspection"]["dimensions"] == {"rows": 1200, "columns": 500, "entries": 8450}

            # 2. Valid HDF5 magic header (.h5ad)
            h5ad_bytes = b"\x89HDF\r\n\x1a\n" + b"\x00" * 64
            h5_res = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"])},
                files={"file": ("visium_hd.h5ad", h5ad_bytes, "application/octet-stream")},
            )
            assert h5_res.status_code == 201
            assert h5_res.json()["data"]["inspection"]["container"] == "HDF5"

            # 2b. Upload CSV & read preview rows, columns, and detected cell types
            csv_bytes = (
                b"barcode,x,y,cell_type,CD8A\n"
                b"AAACAAGT,101.2,204.5,CD8+ T cell,4.2\n"
                b"AAACACCA,115.0,210.1,Macrophage,0.4\n"
            )
            csv_res = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"]), "tissue_type": "Lung"},
                files={"file": ("spatial_cells.csv", csv_bytes, "text/csv")},
            )
            assert csv_res.status_code == 201
            csv_id = csv_res.json()["data"]["dataset"]["id"]
            assert csv_res.json()["data"]["inspection"]["total_rows"] == 2
            assert "CD8+ T cell" in csv_res.json()["data"]["inspection"]["detected_cell_types"]

            prev_res = client.get(f"/api/v1/datasets/{csv_id}/preview?max_rows=5", headers=headers)
            assert prev_res.status_code == 200
            prev_data = prev_res.json()["data"]
            assert prev_data["available_on_disk"] is True
            assert prev_data["preview"]["columns"] == ["barcode", "x", "y", "cell_type", "CD8A"]
            assert len(prev_data["preview"]["rows"]) == 2
            assert prev_data["preview"]["rows"][0][3] == "CD8+ T cell"

            # Unauthenticated or another user cannot read this dataset preview or analyze it
            headers_other, _ = register_and_auth_headers(client, email="spy@spatialbio.org")
            assert client.get(f"/api/v1/datasets/{csv_id}/preview", headers=headers_other).status_code == 404
            assert client.post(f"/api/v1/datasets/{csv_id}/analyze", headers=headers_other).status_code == 404

            # 2c. Process & analyze uploaded CSV via /datasets/{id}/analyze
            analyze_res = client.post(f"/api/v1/datasets/{csv_id}/analyze", headers=headers)
            assert analyze_res.status_code == 200
            an_data = analyze_res.json()["data"]["analysis"]
            assert an_data["processed"] is True
            assert an_data["analyzed_rows"] == 2
            assert an_data["spatial_coordinates_found"] is True
            assert any(g["symbol"] == "CD8A" for g in an_data["genes"])
            assert len(an_data["clusters"]) == 2
            assert len(an_data["spatial_points"]) == 2

            # 2d. Semicolon-delimited CSV with UTF-8 BOM parses cleanly
            bom_csv = b"\xef\xbb\xbfbarcode;x;y;cell_type;TP53\r\nspot1;10;20;Epithelial;2.5\r\n"
            bom_res = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"])},
                files={"file": ("bom_excel.csv", bom_csv, "text/csv")},
            )
            assert bom_res.status_code == 201
            assert bom_res.json()["data"]["inspection"]["columns"][:5] == ["barcode", "x", "y", "cell_type", "TP53"]

            # 3. Unsupported extension rejected
            bad_ext = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"])},
                files={"file": ("malware.exe", b"MZ1234", "application/octet-stream")},
            )
            assert bad_ext.status_code == 400

            # 4. Oversized file rejected (limit = 64 KB)
            oversized = client.post(
                "/api/v1/datasets/upload",
                headers=headers,
                data={"project_id": str(proj["id"])},
                files={"file": ("too_big.csv", b"x" * (70 * 1024), "text/csv")},
            )
            assert oversized.status_code == 413

            # 5. Delete dataset removes record and stored file
            ds_id = mtx_data["dataset"]["id"]
            stored_files_before = list(upload_dir.rglob("*cohort_matrix.mtx"))
            assert len(stored_files_before) == 1

            del_res = client.delete(f"/api/v1/datasets/{ds_id}", headers=headers)
            assert del_res.status_code == 200
            assert client.get(f"/api/v1/datasets/{ds_id}", headers=headers).status_code == 404
            assert list(upload_dir.rglob("*cohort_matrix.mtx")) == []
    finally:
        test_engine.dispose()
