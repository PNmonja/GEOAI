import asyncio
import sys
from pathlib import Path

from fastapi.testclient import TestClient

# Ensure gateway/ is importable whether pytest runs from the repository root
# or from inside the gateway directory.
GATEWAY_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(GATEWAY_DIR))

import main
from main import app


def test_health_endpoint_is_available():
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_root_reports_read_only_gateway():
    with TestClient(app) as client:
        response = client.get("/")

    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "OQTHERA Gateway"
    assert payload["mode"] == "read-only"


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


def test_production_api_docs_are_disabled():
    with TestClient(app) as client:
        response = client.get("/docs")

    assert response.status_code == 404



def test_identical_parallel_lookups_share_one_upstream_request(monkeypatch):
    calls = 0

    async def fake_fetch(request, path, params, token):
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.02)
        return {"results": [{"name": "Quartz"}]}

    monkeypatch.setattr(main, "require_token", lambda: "test-token")
    monkeypatch.setattr(main, "_fetch_mindat_json", fake_fetch)

    async def run():
        app.state.response_cache = {}
        app.state.inflight_requests = {}
        app.state.cache_lock = asyncio.Lock()
        app.state.upstream_slots = asyncio.Semaphore(2)
        request = type("RequestStub", (), {"app": app})()
        results = await asyncio.gather(
            *(main.mindat_get(request, "/geomaterials-search/", {"q": "quartz", "size": 8})
              for _ in range(12))
        )
        return results

    results = asyncio.run(run())
    assert calls == 1
    assert all(result == {"results": [{"name": "Quartz"}]} for result in results)


def test_successful_lookup_is_reused_from_short_cache(monkeypatch):
    calls = 0

    async def fake_fetch(request, path, params, token):
        nonlocal calls
        calls += 1
        return {"results": []}

    monkeypatch.setattr(main, "require_token", lambda: "test-token")
    monkeypatch.setattr(main, "_fetch_mindat_json", fake_fetch)

    async def run():
        app.state.response_cache = {}
        app.state.inflight_requests = {}
        app.state.cache_lock = asyncio.Lock()
        app.state.upstream_slots = asyncio.Semaphore(2)
        request = type("RequestStub", (), {"app": app})()
        first = await main.mindat_get(request, "/geomaterials-search/", {"q": "quartz", "size": 8})
        second = await main.mindat_get(request, "/geomaterials-search/", {"q": "quartz", "size": 8})
        return first, second

    first, second = asyncio.run(run())
    assert calls == 1
    assert first == second == {"results": []}



def test_gateway_returns_retryable_overload_instead_of_queueing_forever():
    with TestClient(app) as client:
        app.state.request_slots = asyncio.Semaphore(0)
        response = client.get("/health")

    assert response.status_code == 503
    assert response.headers["Retry-After"] == "1"
    assert response.json()["detail"] == "Gateway is busy. Please retry shortly."
