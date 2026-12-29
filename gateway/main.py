import asyncio
import base64
import json
import logging
import os
import re
import shutil
import sqlite3
import stat
import time
from pathlib import Path
from collections import defaultdict, deque
from contextlib import asynccontextmanager, contextmanager
from typing import Any
from uuid import uuid4
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

logger = logging.getLogger("oqthera.gateway")

MINDAT_API_BASE = "https://api.mindat.org"
MINDAT_TOKEN = os.getenv("MINDAT_API_TOKEN", "").strip()
GATEWAY_DIR = Path(__file__).resolve().parent
PROJECT_DIR = GATEWAY_DIR.parent
DATA_DIR = Path(os.getenv("OQTHERA_DATA_DIR", str(GATEWAY_DIR / "data"))).expanduser().resolve()
UPLOAD_DIR = DATA_DIR / "uploads"
DATABASE_PATH = DATA_DIR / "oqthera.sqlite3"
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").strip().rstrip("/")
OLLAMA_GEO_MODEL = os.getenv("OLLAMA_GEO_MODEL", "gemma3:4b").strip()
OLLAMA_BOTANIC_MODEL = os.getenv("OLLAMA_BOTANIC_MODEL", "gemma3:4b").strip()
OLLAMA_FOSSIL_MODEL = os.getenv("OLLAMA_FOSSIL_MODEL", "gemma3:4b").strip()
ENVIRONMENT = os.getenv("ENVIRONMENT", "local").lower()
IS_PRODUCTION = ENVIRONMENT == "production"
APP_VERSION = "0.4.0"
AI_LABELS = {"geo": "NOK IA", "botanic": "TURK IA", "fossil": "ALEMÁN IA"}
AI_MODELS = {"geo": OLLAMA_GEO_MODEL, "botanic": OLLAMA_BOTANIC_MODEL, "fossil": OLLAMA_FOSSIL_MODEL}
IMAGE_TYPES = {
    "image/jpeg": (".jpg", b"\xff\xd8\xff"),
    "image/png": (".png", b"\x89PNG\r\n\x1a\n"),
    "image/webp": (".webp", None),
}
PUBLIC_EXTENSIONS = {".avif", ".css", ".html", ".ico", ".jpeg", ".jpg", ".js", ".json", ".png", ".svg", ".txt", ".webmanifest", ".webp", ".xml"}
PRIVATE_TOP_LEVEL = {"gateway", "ml", "scripts", "datos", "models", "node_modules", ".github", ".git"}

_raw_origins = os.getenv("ALLOWED_ORIGINS", "https://pnmonja.github.io")
ALLOWED_ORIGINS = [item.strip().rstrip("/") for item in _raw_origins.split(",") if item.strip()]
if "*" in ALLOWED_ORIGINS:
    raise RuntimeError("Wildcard CORS origins are forbidden. Configure exact trusted origins.")
if any(not re.match(r"^https://[A-Za-z0-9.-]+(?::[0-9]+)?$", origin) for origin in ALLOWED_ORIGINS):
    raise RuntimeError("ALLOWED_ORIGINS must contain exact HTTPS origins only.")

WINDOW_SECONDS = 60
MAX_REQUESTS_PER_WINDOW = int(os.getenv("MAX_REQUESTS_PER_WINDOW", "30"))
MAX_AI_REQUESTS_PER_WINDOW = int(os.getenv("MAX_AI_REQUESTS_PER_WINDOW", "120"))
MAX_TRACKED_CLIENTS = 10_000
MAX_UPSTREAM_BYTES = 1_000_000
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_QUEUED_JOBS = int(os.getenv("MAX_QUEUED_JOBS", "256"))
AI_WORKERS = int(os.getenv("AI_WORKERS", "1"))
JOB_RETENTION_SECONDS = 30 * 24 * 60 * 60
MAX_VISION_RESPONSE_BYTES = 1_000_000
MINDAT_TIMEOUT = httpx.Timeout(12.0, connect=4.0)
OLLAMA_TIMEOUT = httpx.Timeout(600.0, connect=5.0)
OLLAMA_STATUS_TIMEOUT = httpx.Timeout(3.0, connect=1.0)
_requests: dict[str, deque[float]] = defaultdict(deque)

ollama_url = urlsplit(OLLAMA_BASE_URL)
if ollama_url.scheme != "http" or ollama_url.hostname not in {"127.0.0.1", "localhost"} or ollama_url.path not in ("", "/") or ollama_url.query or ollama_url.fragment or ollama_url.username or ollama_url.password:
    raise RuntimeError("OLLAMA_BASE_URL must point to a local Ollama service on localhost.")
if any(not re.fullmatch(r"[A-Za-z0-9._:-]{1,100}", model) for model in AI_MODELS.values()):
    raise RuntimeError("Ollama model names contain unsupported characters.")
if MAX_QUEUED_JOBS < 1 or MAX_QUEUED_JOBS > 1_024:
    raise RuntimeError("MAX_QUEUED_JOBS must be between 1 and 1024.")
if AI_WORKERS < 1 or AI_WORKERS > 8:
    raise RuntimeError("AI_WORKERS must be between 1 and 8.")


def db_connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH, timeout=30)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA busy_timeout=30000")
    connection.execute("PRAGMA synchronous=FULL")
    connection.execute("PRAGMA wal_autocheckpoint=1000")
    return connection


@contextmanager
def db_session():
    connection = db_connect()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def init_database() -> None:
    DATA_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    if stat.S_IMODE(DATA_DIR.stat().st_mode) & 0o077 or stat.S_IMODE(UPLOAD_DIR.stat().st_mode) & 0o077:
        raise RuntimeError("OQTHERA data and upload directories must not be accessible to group or other users (chmod 700).")
    with db_session() as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute(
            """CREATE TABLE IF NOT EXISTS identification_jobs (
                id TEXT PRIMARY KEY,
                ai_type TEXT NOT NULL,
                status TEXT NOT NULL,
                image_file TEXT,
                result_json TEXT,
                error TEXT,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            )"""
        )
        now = time.time()
        connection.execute(
            "DELETE FROM identification_jobs WHERE status IN ('completed','failed') AND updated_at < ?",
            (now - JOB_RETENTION_SECONDS,),
        )
        connection.execute(
            "DELETE FROM identification_jobs WHERE status = 'receiving' AND created_at < ?",
            (now - 60 * 60,),
        )
        connection.execute(
            "UPDATE identification_jobs SET status='queued', updated_at=? WHERE status='processing'",
            (now,),
        )
    DATABASE_PATH.chmod(0o600)
    for path in UPLOAD_DIR.glob("*.part"):
        path.unlink(missing_ok=True)
    cleanup_orphan_uploads()


def cleanup_expired_jobs() -> None:
    now = time.time()
    with db_session() as connection:
        connection.execute(
            "DELETE FROM identification_jobs WHERE status IN ('completed','failed') AND updated_at < ?",
            (now - JOB_RETENTION_SECONDS,),
        )
        connection.execute(
            "DELETE FROM identification_jobs WHERE status='receiving' AND created_at < ?",
            (now - 60 * 60,),
        )


def cleanup_orphan_uploads() -> None:
    with db_session() as connection:
        rows = connection.execute(
            "SELECT id, status, image_file, created_at FROM identification_jobs"
        ).fetchall()
    referenced = {row["image_file"] for row in rows if row["image_file"]}
    now = time.time()
    for row in rows:
        if row["status"] == "receiving" and now - row["created_at"] < 60 * 60:
            referenced.add(f"{row['id']}.part")
            referenced.update(f"{row['id']}{extension}" for extension, _ in IMAGE_TYPES.values())
    for path in UPLOAD_DIR.iterdir():
        if path.is_file() and path.name not in referenced:
            path.unlink(missing_ok=True)


def queue_depth() -> int:
    with db_session() as connection:
        row = connection.execute(
            "SELECT COUNT(*) AS count FROM identification_jobs WHERE status IN ('receiving','queued','processing')"
        ).fetchone()
    return int(row["count"])


def queue_statistics() -> dict[str, Any]:
    with db_session() as connection:
        rows = connection.execute(
            "SELECT status, COUNT(*) AS count FROM identification_jobs GROUP BY status"
        ).fetchall()
    counts = {row["status"]: int(row["count"]) for row in rows}
    disk = shutil.disk_usage(DATA_DIR)
    return {
        "counts": counts,
        "diskUsageBytes": disk.total - disk.free,
        "diskFreeBytes": disk.free,
    }


def reserve_job(ai_type: str) -> tuple[str, int] | None:
    now = time.time()
    with db_session() as connection:
        connection.execute("BEGIN IMMEDIATE")
        active = connection.execute(
            "SELECT COUNT(*) AS count FROM identification_jobs WHERE status IN ('receiving','queued','processing')"
        ).fetchone()["count"]
        if active >= MAX_QUEUED_JOBS:
            connection.rollback()
            return None
        job_id = uuid4().hex
        connection.execute(
            "INSERT INTO identification_jobs (id, ai_type, status, created_at, updated_at) VALUES (?, ?, 'receiving', ?, ?)",
            (job_id, ai_type, now, now),
        )
        connection.commit()
    return job_id, int(active) + 1


def queue_job(job_id: str, image_file: str) -> None:
    with db_session() as connection:
        cursor = connection.execute(
            "UPDATE identification_jobs SET status='queued', image_file=?, updated_at=? WHERE id=? AND status='receiving'",
            (image_file, time.time(), job_id),
        )
        if cursor.rowcount != 1:
            raise RuntimeError("The identification job could not be queued.")


def remove_job(job_id: str) -> None:
    with db_session() as connection:
        connection.execute("DELETE FROM identification_jobs WHERE id=?", (job_id,))


def remove_upload(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logger.exception("Could not remove temporary image file path=%s", path.name)


def claim_job() -> dict[str, Any] | None:
    with db_session() as connection:
        connection.execute("BEGIN IMMEDIATE")
        row = connection.execute(
            "SELECT id, ai_type, image_file FROM identification_jobs WHERE status='queued' ORDER BY created_at LIMIT 1"
        ).fetchone()
        if row is None:
            connection.commit()
            return None
        connection.execute(
            "UPDATE identification_jobs SET status='processing', updated_at=? WHERE id=?",
            (time.time(), row["id"]),
        )
        connection.commit()
    return dict(row)


def save_job_result(job_id: str, result: dict[str, Any]) -> None:
    with db_session() as connection:
        connection.execute(
            "UPDATE identification_jobs SET status='completed', image_file=NULL, result_json=?, error=NULL, updated_at=? WHERE id=?",
            (json.dumps(result, ensure_ascii=False), time.time(), job_id),
        )


def fail_job(job_id: str, message: str) -> None:
    with db_session() as connection:
        connection.execute(
            "UPDATE identification_jobs SET status='failed', image_file=NULL, error=?, updated_at=? WHERE id=?",
            (message[:500], time.time(), job_id),
        )


def read_job(job_id: str) -> dict[str, Any] | None:
    with db_session() as connection:
        row = connection.execute(
            "SELECT id, ai_type, status, result_json, error, created_at FROM identification_jobs WHERE id=?",
            (job_id,),
        ).fetchone()
    if row is None:
        return None
    job = dict(row)
    if job["result_json"]:
        job["result"] = json.loads(job.pop("result_json"))
    else:
        job.pop("result_json")
    return job


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(init_database)
    app.state.http = httpx.AsyncClient(
        base_url=MINDAT_API_BASE,
        timeout=MINDAT_TIMEOUT,
        follow_redirects=False,
        limits=httpx.Limits(max_connections=AI_WORKERS + 32, max_keepalive_connections=AI_WORKERS + 16),
        headers={"Accept": "application/json", "User-Agent": "OQTHERA-Local/0.4"},
    )
    app.state.ollama_status_cache = {"checked_at": 0.0, "value": None}
    app.state.ollama_status_lock = asyncio.Lock()
    workers = [asyncio.create_task(run_ai_worker(app), name=f"oqthera-ai-worker-{index + 1}") for index in range(AI_WORKERS)]
    try:
        yield
    finally:
        for worker in workers:
            worker.cancel()
        await asyncio.gather(*workers, return_exceptions=True)
        await app.state.http.aclose()


app = FastAPI(
    title="OQTHERA Local Server",
    version=APP_VERSION,
    description="Gateway for Mindat queries and photo-based nature identification.",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
    debug=False,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Accept", "Content-Type", "X-OQTHERA-AI"],
    max_age=600,
)


@app.middleware("http")
async def security_headers_and_request_id(request: Request, call_next):
    request_id = uuid4().hex
    started = time.monotonic()
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Unhandled gateway error request_id=%s", request_id)
        response = JSONResponse(status_code=500, content={"detail": "Internal server error.", "request_id": request_id})
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cache-Control"] = "no-store"
    response.headers["Cross-Origin-Resource-Policy"] = "same-site"
    response.headers["X-Request-ID"] = request_id
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains" if IS_PRODUCTION else "max-age=0"
    logger.info(
        "request_complete request_id=%s method=%s path=%s status=%s duration_ms=%d",
        request_id, request.method, request.url.path, response.status_code,
        int((time.monotonic() - started) * 1000),
    )
    return response


def check_rate_limit(request: Request, limit: int = MAX_REQUESTS_PER_WINDOW) -> None:
    # Use the direct ASGI peer address. Do not trust arbitrary X-Forwarded-For values.
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _requests.get(client_ip)
    if bucket is None:
        if len(_requests) >= MAX_TRACKED_CLIENTS:
            # Evict expired buckets before refusing a new client.
            expired = [key for key, values in _requests.items()
                       if not values or now - values[-1] >= WINDOW_SECONDS]
            for key in expired[:1000]:
                _requests.pop(key, None)
        if len(_requests) >= MAX_TRACKED_CLIENTS:
            raise HTTPException(status_code=503, detail="Temporary capacity limit reached.")
        bucket = _requests[client_ip]
    while bucket and now - bucket[0] >= WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(status_code=429, detail="Too many requests. Try again shortly.")
    bucket.append(now)


def parse_identification(text: str) -> dict[str, Any]:
    try:
        result = json.loads(text)
    except (ValueError, TypeError):
        raise HTTPException(status_code=502, detail="The identification service returned an invalid result.")
    categories = {"plant", "rock_or_mineral", "fossil", "not_natural", "uncertain"}
    confidence_levels = {"low", "medium", "high"}
    if not isinstance(result, dict) or result.get("category") not in categories:
        raise HTTPException(status_code=502, detail="The identification service returned an invalid result.")
    if result.get("confidence") not in confidence_levels:
        raise HTTPException(status_code=502, detail="The identification service returned an invalid result.")

    def clean_text(value: Any, maximum: int) -> str:
        return value[:maximum].strip() if isinstance(value, str) else ""

    def clean_list(value: Any, maximum_items: int) -> list[str]:
        if not isinstance(value, list):
            return []
        return [clean_text(item, 300) for item in value[:maximum_items] if isinstance(item, str) and item.strip()]

    return {
        "category": result["category"],
        "name": clean_text(result.get("name"), 160),
        "scientificName": clean_text(result.get("scientificName"), 160),
        "confidence": result["confidence"],
        "visualEvidence": clean_list(result.get("visualEvidence"), 5),
        "alternatives": clean_list(result.get("alternatives"), 3),
        "caveat": clean_text(result.get("caveat"), 500),
    }


def image_header_matches(mime_type: str, header: bytes) -> bool:
    signature = IMAGE_TYPES[mime_type][1]
    if signature:
        return header.startswith(signature)
    return len(header) >= 12 and header.startswith(b"RIFF") and header[8:12] == b"WEBP"


async def store_image_upload(request: Request, job_id: str, mime_type: str) -> tuple[str, int]:
    extension = IMAGE_TYPES[mime_type][0]
    partial_path = UPLOAD_DIR / f"{job_id}.part"
    final_path = UPLOAD_DIR / f"{job_id}{extension}"
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_IMAGE_BYTES:
                raise HTTPException(status_code=413, detail="Image exceeds the 8 MB limit.")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid Content-Length.")

    size = 0
    header = bytearray()
    try:
        descriptor = os.open(partial_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "wb") as image_file:
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_IMAGE_BYTES:
                    raise HTTPException(status_code=413, detail="Image exceeds the 8 MB limit.")
                if len(header) < 12:
                    header.extend(chunk[:12 - len(header)])
                image_file.write(chunk)
        if not size or not image_header_matches(mime_type, bytes(header)):
            raise HTTPException(status_code=422, detail="Image data does not match its content type.")
        partial_path.replace(final_path)
    except OSError as error:
        remove_upload(partial_path)
        remove_upload(final_path)
        raise HTTPException(status_code=507, detail="Local storage is full or unavailable.") from error
    except Exception:
        remove_upload(partial_path)
        remove_upload(final_path)
        raise
    return final_path.name, size


def job_model(ai_type: str) -> str:
    return AI_MODELS[ai_type]


async def get_ollama_status(request: Request) -> dict[str, Any]:
    cache = request.app.state.ollama_status_cache
    now = time.monotonic()
    if cache["value"] is not None and now - cache["checked_at"] < 5:
        return cache["value"]
    async with request.app.state.ollama_status_lock:
        now = time.monotonic()
        if cache["value"] is not None and now - cache["checked_at"] < 5:
            return cache["value"]
        try:
            async with request.app.state.http.stream(
                "GET",
                f"{OLLAMA_BASE_URL}/api/tags",
                timeout=OLLAMA_STATUS_TIMEOUT,
            ) as response:
                if response.status_code != 200:
                    raise RuntimeError(f"Ollama returned HTTP {response.status_code}.")
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > 100_000:
                        raise RuntimeError("Ollama model list exceeded the safety limit.")
            data = json.loads(body)
            installed = {
                item.get("name")
                for item in data.get("models", [])
                if isinstance(item, dict) and isinstance(item.get("name"), str)
            } if isinstance(data, dict) and isinstance(data.get("models", []), list) else set()
            status = {
                "online": True,
                "models": {
                    ai_type: {
                        "aiName": AI_LABELS[ai_type],
                        "model": model,
                        "available": model in installed,
                    }
                    for ai_type, model in AI_MODELS.items()
                },
            }
        except (httpx.HTTPError, RuntimeError, ValueError, UnicodeDecodeError) as error:
            logger.info("Local Ollama service unavailable: %s", error)
            status = {
                "online": False,
                "models": {
                    ai_type: {
                        "aiName": AI_LABELS[ai_type],
                        "model": model,
                        "available": False,
                    }
                    for ai_type, model in AI_MODELS.items()
                },
            }
        cache["checked_at"] = time.monotonic()
        cache["value"] = status
        return status


def vision_prompt(ai_type: str) -> str:
    if ai_type == "geo":
        scope = "Identify the visible rock or mineral, using a broad rock group when species-level identification is not supported."
    elif ai_type == "botanic":
        scope = "Identify the visible plant, using a broad plant group or genus when species-level identification is not supported."
    else:
        scope = ("Identify the visible fossil cautiously. Distinguish body fossils from trace fossils; describe only visible morphology and preservation. "
                 "Do not infer geological age, locality, provenance, authenticity, or legal status from appearance alone.")
    return (
        f"{scope} Reply only with valid JSON in Spanish using exactly these fields: "
        "category (plant, rock_or_mineral, fossil, not_natural, or uncertain), name, scientificName, confidence "
        "(low, medium, or high), visualEvidence (array with at most five visible clues), alternatives "
        "(array with at most three plausible alternatives), caveat. Never invent a species or mineral. "
        "Use uncertain and low confidence when the photo is ambiguous or lacks diagnostic detail. "
        "Describe only visible evidence. Do not infer edibility, toxicity, medicinal use, safety, locality, "
        "or hidden properties. State that this is a preliminary photo-based suggestion, not a confirmed identification."
    )


async def run_local_identification(app: FastAPI, job: dict[str, Any]) -> dict[str, Any]:
    image_path = UPLOAD_DIR / job["image_file"]
    if not image_path.is_file() or image_path.resolve().parent != UPLOAD_DIR.resolve():
        raise RuntimeError("The queued image is no longer available on local storage.")
    image = await asyncio.to_thread(image_path.read_bytes)
    encoded = base64.b64encode(image).decode("ascii")
    model = job_model(job["ai_type"])
    payload = {
        "model": model,
        "messages": [{
            "role": "user",
            "content": vision_prompt(job["ai_type"]),
            "images": [encoded],
        }],
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.1},
        "keep_alive": "30m",
    }
    async with app.state.http.stream(
        "POST",
        f"{OLLAMA_BASE_URL}/api/chat",
        json=payload,
        timeout=OLLAMA_TIMEOUT,
    ) as response:
        if response.status_code == 404:
            raise RuntimeError(f"Local model '{model}' is not installed. Run `ollama pull {model}` first.")
        if response.status_code != 200:
            raise RuntimeError(f"Local Ollama returned HTTP {response.status_code}.")
        body = bytearray()
        async for chunk in response.aiter_bytes():
            body.extend(chunk)
            if len(body) > MAX_VISION_RESPONSE_BYTES:
                raise RuntimeError("Local model response exceeded the safety limit.")
    try:
        data = json.loads(body)
        message = data.get("message", {}) if isinstance(data, dict) else {}
        text = message.get("content") if isinstance(message, dict) else None
    except (ValueError, UnicodeDecodeError):
        raise RuntimeError("Local model returned invalid JSON.")
    if not isinstance(text, str) or not text.strip():
        raise RuntimeError("Local model returned no usable identification.")
    return {
        "aiName": AI_LABELS[job["ai_type"]],
        "model": model,
        "inference": "local",
        "result": parse_identification(text),
    }


async def run_ai_worker(app: FastAPI) -> None:
    next_cleanup = time.monotonic() + 60 * 60
    while True:
        if time.monotonic() >= next_cleanup:
            try:
                await asyncio.to_thread(cleanup_expired_jobs)
                await asyncio.to_thread(cleanup_orphan_uploads)
            except Exception:
                logger.exception("Could not clean up expired local identification data")
            next_cleanup = time.monotonic() + 60 * 60
        try:
            job = await asyncio.to_thread(claim_job)
        except Exception:
            logger.exception("Could not read the local identification queue")
            await asyncio.sleep(1)
            continue
        if job is None:
            await asyncio.sleep(0.5)
            continue
        image_path = UPLOAD_DIR / (job.get("image_file") or "")
        try:
            result = await run_local_identification(app, job)
            await asyncio.to_thread(save_job_result, job["id"], result)
        except Exception as error:
            logger.exception("Local identification failed job_id=%s", job["id"])
            try:
                await asyncio.to_thread(fail_job, job["id"], str(error) or "Local identification failed.")
            except sqlite3.Error:
                logger.exception("Could not save failed job status job_id=%s", job["id"])
        finally:
            remove_upload(image_path)


def require_token() -> str:
    if not MINDAT_TOKEN:
        raise HTTPException(status_code=503, detail="Mindat API access is not configured on this server.")
    return MINDAT_TOKEN


async def mindat_get(request: Request, path: str, params: dict[str, Any]) -> Any:
    token = require_token()
    headers = {"Authorization": f"Token {token}"}
    try:
        async with request.app.state.http.stream("GET", path, params=params, headers=headers) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                raise HTTPException(status_code=502, detail="Mindat returned an unexpected redirect.")
            if response.status_code in (401, 403):
                logger.error("Mindat credentials or permissions rejected (HTTP %s).", response.status_code)
                raise HTTPException(status_code=502, detail="Mindat rejected the configured credentials or permissions.")
            if response.status_code == 429:
                raise HTTPException(status_code=503, detail="Mindat rate limit reached.")
            if response.status_code >= 500:
                logger.warning("Mindat upstream error status=%s endpoint=%s", response.status_code, path)
                raise HTTPException(status_code=502, detail="Mindat is temporarily unavailable.")
            if response.status_code >= 400:
                raise HTTPException(status_code=400, detail="Mindat rejected this query.")
            content_type = response.headers.get("content-type", "").lower()
            if "application/json" not in content_type:
                raise HTTPException(status_code=502, detail="Mindat returned an unexpected content type.")
            body = bytearray()
            async for chunk in response.aiter_bytes():
                body.extend(chunk)
                if len(body) > MAX_UPSTREAM_BYTES:
                    raise HTTPException(status_code=502, detail="Mindat response exceeded the safety limit.")
        try:
            return json.loads(body)
        except (ValueError, UnicodeDecodeError):
            raise HTTPException(status_code=502, detail="Mindat returned invalid JSON.")
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Mindat did not respond in time.")
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Could not reach Mindat.")


@app.get("/")
async def root():
    return {
        "service": "OQTHERA Local Server",
        "version": APP_VERSION,
        "status": "online",
        "mindat_configured": bool(MINDAT_TOKEN),
        "ai_profiles": {
            ai_type: {"name": AI_LABELS[ai_type], "model": model}
            for ai_type, model in AI_MODELS.items()
        },
        "mode": "self-hosted-local",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/api/v1/identify/photo")
async def identify_photo(request: Request):
    ai_type = request.headers.get("x-oqthera-ai", "").strip().lower()
    if ai_type not in AI_LABELS:
        raise HTTPException(status_code=422, detail="Select NOK IA, TURK IA, or ALEMÁN IA.")
    mime_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if mime_type not in IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Use a JPEG, PNG, or WebP image.")
    check_rate_limit(request, limit=MAX_AI_REQUESTS_PER_WINDOW)
    model_status = await get_ollama_status(request)
    if not model_status["online"]:
        raise HTTPException(status_code=503, detail="The local Ollama server is offline.")
    if not model_status["models"][ai_type]["available"]:
        model = job_model(ai_type)
        raise HTTPException(status_code=503, detail=f"Local model '{model}' is missing. Install it with `ollama pull {model}`.")
    reservation = await asyncio.to_thread(reserve_job, ai_type)
    if reservation is None:
        raise HTTPException(status_code=503, detail="The local identification queue is full. Try again when a task finishes.")
    job_id, queue_position = reservation
    image_file = None
    try:
        image_file, _ = await store_image_upload(request, job_id, mime_type)
        await asyncio.to_thread(queue_job, job_id, image_file)
    except Exception:
        if image_file:
            remove_upload(UPLOAD_DIR / image_file)
        try:
            await asyncio.to_thread(remove_job, job_id)
        except sqlite3.Error:
            logger.exception("Could not remove failed upload reservation job_id=%s", job_id)
        raise
    return JSONResponse(
        status_code=202,
        content={
            "jobId": job_id,
            "status": "queued",
            "aiName": AI_LABELS[ai_type],
            "model": job_model(ai_type),
            "queuePosition": queue_position,
            "queueLimit": MAX_QUEUED_JOBS,
        },
    )


@app.get("/api/v1/identify/jobs/{job_id}")
async def identification_job(job_id: str):
    if not re.fullmatch(r"[0-9a-f]{32}", job_id):
        raise HTTPException(status_code=404, detail="Identification job not found.")
    job = await asyncio.to_thread(read_job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Identification job not found.")
    return job


@app.get("/api/v1/ai/status")
async def local_ai_status(request: Request):
    status = await get_ollama_status(request)
    queue = await asyncio.to_thread(queue_statistics)
    return {
        **status,
        "queueDepth": sum(queue["counts"].get(state, 0) for state in ("receiving", "queued", "processing")),
        "queueCounts": queue["counts"],
        "queueLimit": MAX_QUEUED_JOBS,
        "workers": AI_WORKERS,
        "processing": "local",
        "imageLimitBytes": MAX_IMAGE_BYTES,
        "diskUsageBytes": queue["diskUsageBytes"],
        "diskFreeBytes": queue["diskFreeBytes"],
    }


def public_asset_path(asset_path: str) -> Path:
    normalized = asset_path.strip("/") or "index.html"
    parts = Path(normalized).parts
    if any(part.startswith(".") for part in parts) or (parts and parts[0] in PRIVATE_TOP_LEVEL):
        raise HTTPException(status_code=404, detail="Web asset not found.")
    target = (PROJECT_DIR / normalized).resolve()
    if not target.is_relative_to(PROJECT_DIR) or target.suffix.lower() not in PUBLIC_EXTENSIONS or not target.is_file():
        raise HTTPException(status_code=404, detail="Web asset not found.")
    return target


@app.get("/GEOAI", include_in_schema=False)
@app.get("/GEOAI/", include_in_schema=False)
@app.get("/GEOAI/{asset_path:path}", include_in_schema=False)
async def serve_local_web(asset_path: str = ""):
    return FileResponse(public_asset_path(asset_path))


@app.get("/api/v1/minerals/search")
async def search_minerals(
    request: Request,
    q: str = Query(..., min_length=2, max_length=80),
    size: int = Query(8, ge=1, le=20),
):
    check_rate_limit(request)
    query = " ".join(q.split())
    if len(query) < 2 or any(ord(char) < 32 for char in query):
        raise HTTPException(status_code=422, detail="Search text is invalid.")
    result = await mindat_get(request, "/geomaterials-search/", {"q": query, "size": size})
    return {"source": "Mindat API", "query": query, "results": result}


@app.get("/api/v1/minerals/{mindat_id}")
async def mineral_detail(request: Request, mindat_id: int):
    check_rate_limit(request)
    if mindat_id <= 0 or mindat_id > 2_147_483_647:
        raise HTTPException(status_code=422, detail="Invalid Mindat identifier.")
    result = await mindat_get(request, f"/geomaterials/{mindat_id}/", {"format": "json"})
    return {"source": "Mindat API", "mindat_id": mindat_id, "result": result}
