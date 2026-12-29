import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure gateway/ is importable whether pytest runs from the repository root
# or from inside the gateway directory.
GATEWAY_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(GATEWAY_DIR))

import main
from backup import create_backup, restore_backup
from main import app


@pytest.fixture(autouse=True)
def temporary_gateway_data(monkeypatch, tmp_path):
    data_dir = tmp_path / "oqthera-data"
    monkeypatch.setattr(main, "DATA_DIR", data_dir)
    monkeypatch.setattr(main, "UPLOAD_DIR", data_dir / "uploads")
    monkeypatch.setattr(main, "DATABASE_PATH", data_dir / "oqthera.sqlite3")


def test_health_endpoint_is_available():
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_reports_self_hosted_local_server():
    with TestClient(app) as client:
        response = client.get("/")

    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "OQTHERA Local Server"
    assert payload["mode"] == "self-hosted-local"
    assert payload["ai_profiles"]["geo"]["name"] == "NOK IA"
    assert payload["ai_profiles"]["botanic"]["name"] == "TURK IA"
    assert payload["ai_profiles"]["fossil"]["name"] == "ALEMÁN IA"


def test_photo_identification_requires_ai_profile():
    with TestClient(app) as client:
        response = client.post("/api/v1/identify/photo", content=b"\xff\xd8\xfftest", headers={"Content-Type": "image/jpeg"})

    assert response.status_code == 422
    assert response.json()["detail"] == "Select NOK IA, TURK IA, or ALEMÁN IA."


def test_local_status_reports_installed_profiles(monkeypatch):
    original_client = main.httpx.AsyncClient

    def upstream(request):
        return main.httpx.Response(
            200,
            json={"models": [{"name": "gemma3:4b"}]},
        )

    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: original_client(transport=main.httpx.MockTransport(upstream)),
    )
    with TestClient(app) as client:
        response = client.get("/api/v1/ai/status")

    assert response.status_code == 200
    status = response.json()
    assert status["processing"] == "local"
    assert status["models"]["geo"]["aiName"] == "NOK IA"
    assert status["models"]["botanic"]["aiName"] == "TURK IA"
    assert status["models"]["fossil"]["aiName"] == "ALEMÁN IA"
    assert status["models"]["geo"]["available"] is True
    assert status["queueCounts"] == {}
    assert status["diskFreeBytes"] > 0


def test_photo_identification_uses_local_model_and_persists_result(monkeypatch):
    response_text = (
        '{"category":"rock_or_mineral","name":"Granito","scientificName":"Granito",'
        '"confidence":"low","visualEvidence":["textura granular"],'
        '"alternatives":["Diorita"],"caveat":"Identificación preliminar."}'
    )

    def upstream(request):
        if request.url.path.endswith("/api/tags"):
            return main.httpx.Response(200, json={"models": [{"name": "gemma3:4b"}]})
        assert request.url.path.endswith("/api/chat")
        payload = main.json.loads(request.content)
        assert payload["model"] == "gemma3:4b"
        assert payload["messages"][0]["images"]
        return main.httpx.Response(200, json={"message": {"content": response_text}})

    original_client = main.httpx.AsyncClient
    monkeypatch.setattr(
        main.httpx,
        "AsyncClient",
        lambda **kwargs: original_client(transport=main.httpx.MockTransport(upstream)),
    )
    jpeg = b"\xff\xd8\xff" + b"test-image"
    headers = {"Content-Type": "image/jpeg", "X-OQTHERA-AI": "geo"}

    with TestClient(app) as client:
        response = client.post("/api/v1/identify/photo", content=jpeg, headers=headers)
        assert response.status_code == 202
        job_id = response.json()["jobId"]
        for _ in range(20):
            job = client.get(f"/api/v1/identify/jobs/{job_id}").json()
            if job["status"] in {"completed", "failed"}:
                break
            time.sleep(0.05)

    assert job["status"] == "completed"
    assert job["result"]["aiName"] == "NOK IA"
    assert job["result"]["model"] == "gemma3:4b"
    assert job["result"]["result"]["name"] == "Granito"
    assert not list(main.UPLOAD_DIR.iterdir())
    assert main.DATABASE_PATH.stat().st_mode & 0o777 == 0o600
    assert main.DATA_DIR.stat().st_mode & 0o777 == 0o700
    assert main.UPLOAD_DIR.stat().st_mode & 0o777 == 0o700


def test_security_headers_are_present():
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Cache-Control"] == "no-store"
    assert response.headers["X-Request-ID"]


def test_invalid_mindat_identifier_is_rejected():
    with TestClient(app) as client:
        response = client.get("/api/v1/minerals/0")

    assert response.status_code == 422


def test_local_api_docs_are_available():
    with TestClient(app) as client:
        response = client.get("/docs")

    assert response.status_code == 200


def test_local_web_server_does_not_expose_gateway_files():
    with TestClient(app) as client:
        page = client.get("/GEOAI/identificacion-visual.html")
        secret = client.get("/GEOAI/gateway/.env.example")

    assert page.status_code == 200
    assert "IDENTIFICACIÓN VISUAL" in page.text
    assert secret.status_code == 404


def test_backup_keeps_results_but_omits_pending_photo_jobs(tmp_path):
    database_path = tmp_path / "source.sqlite3"
    with main.sqlite3.connect(database_path) as connection:
        connection.execute("CREATE TABLE identification_jobs (id TEXT, status TEXT)")
        connection.execute("INSERT INTO identification_jobs VALUES ('done', 'completed')")
        connection.execute("INSERT INTO identification_jobs VALUES ('pending', 'queued')")

    backup_path = create_backup(database_path, tmp_path / "backups with spaces #1")
    with main.sqlite3.connect(backup_path) as connection:
        statuses = connection.execute("SELECT status FROM identification_jobs").fetchall()

    assert statuses == [("completed",)]
    restored_path = restore_backup(backup_path, tmp_path / "restored" / "oqthera.sqlite3")
    with main.sqlite3.connect(restored_path) as connection:
        restored = connection.execute("SELECT id, status FROM identification_jobs").fetchall()
    assert restored == [("done", "completed")]


def test_queue_reservations_stay_bounded_under_150_simultaneous_requests(monkeypatch):
    monkeypatch.setattr(main, "MAX_QUEUED_JOBS", 128)
    main.init_database()
    with ThreadPoolExecutor(max_workers=150) as executor:
        reservations = list(executor.map(lambda _: main.reserve_job("geo"), range(150)))

    accepted = [item for item in reservations if item is not None]
    assert len(accepted) == 128
    assert main.queue_depth() == 128


def test_restart_requeues_processing_job_and_keeps_its_temporary_image():
    main.init_database()
    reservation = main.reserve_job("geo")
    assert reservation is not None
    job_id, _ = reservation
    main.UPLOAD_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    image_path = main.UPLOAD_DIR / f"{job_id}.jpg"
    image_path.write_bytes(b"\xff\xd8\xfftest")
    main.queue_job(job_id, image_path.name)
    claimed = main.claim_job()
    assert claimed and claimed["id"] == job_id

    main.init_database()
    recovered = main.read_job(job_id)

    assert recovered["status"] == "queued"
    assert image_path.is_file()
    assert main.claim_job()["id"] == job_id


def test_upload_cleanup_preserves_active_upload_and_removes_stale_reservation():
    main.init_database()
    reservation = main.reserve_job("geo")
    assert reservation is not None
    job_id, _ = reservation
    partial_path = main.UPLOAD_DIR / f"{job_id}.part"
    partial_path.write_bytes(b"partial")

    main.cleanup_orphan_uploads()
    assert partial_path.is_file()

    with main.db_session() as connection:
        connection.execute(
            "UPDATE identification_jobs SET created_at=? WHERE id=?",
            (time.time() - 2 * 60 * 60, job_id),
        )
    main.cleanup_expired_jobs()
    main.cleanup_orphan_uploads()

    assert not partial_path.exists()
    assert main.read_job(job_id) is None


def test_ollama_endpoint_is_pinned_to_loopback():
    assert main.ollama_url.hostname in {"127.0.0.1", "localhost"}
    assert main.ollama_url.scheme == "http"
