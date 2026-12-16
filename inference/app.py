"""Bounded, self-hostable OQTHERA inference API.

No model is bundled. Endpoints fail closed with 503 until an evaluated ONNX model
is installed. Uploaded image bytes are processed in memory and never persisted.
"""
from __future__ import annotations

import asyncio
import io
import json
import logging
import os
from pathlib import Path
from typing import Any

import onnxruntime as ort
from fastapi import FastAPI, File, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("oqthera.inference")

MAX_UPLOAD = int(os.getenv("OQTHERA_MAX_UPLOAD_BYTES", str(8 * 1024 * 1024)))
MAX_PIXELS = int(os.getenv("OQTHERA_MAX_PIXELS", "20000000"))
MAX_CONCURRENT = int(os.getenv("OQTHERA_MAX_CONCURRENT", "2"))
QUEUE_WAIT = float(os.getenv("OQTHERA_QUEUE_WAIT_SECONDS", "0.15"))
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
semaphore = asyncio.Semaphore(MAX_CONCURRENT)
MODELS: dict[str, ort.InferenceSession | None] = {"mineral": None, "plant": None}
MODEL_PATHS = {
    "mineral": Path(os.getenv("OQTHERA_MINERALS_MODEL", "inference/models/minerals.onnx")),
    "plant": Path(os.getenv("OQTHERA_PLANTS_MODEL", "inference/models/plants.onnx")),
}

app = FastAPI(title="OQTHERA Self-hosted Inference", version="0.1.0", docs_url=None, redoc_url=None)


@app.on_event("startup")
def load_models() -> None:
    for kind, path in MODEL_PATHS.items():
        if not path.is_file():
            logger.warning("%s model not installed; endpoint remains unavailable", kind)
            continue
        try:
            MODELS[kind] = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
            logger.info("%s model loaded", kind)
        except Exception:
            logger.exception("%s model could not be loaded", kind)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/ready")
async def ready() -> dict[str, Any]:
    loaded = {kind: model is not None for kind, model in MODELS.items()}
    return {"ready": any(loaded.values()), "models": loaded}


async def read_image(upload: UploadFile) -> tuple[bytes, tuple[int, int]]:
    if upload.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Formato no admitido. Usa JPEG, PNG o WEBP.")
    raw = await upload.read(MAX_UPLOAD + 1)
    if len(raw) > MAX_UPLOAD:
        raise HTTPException(413, "La imagen supera el límite de 8 MiB.")
    if not raw:
        raise HTTPException(400, "La imagen está vacía.")
    try:
        with Image.open(io.BytesIO(raw)) as image:
            image.verify()
        with Image.open(io.BytesIO(raw)) as image:
            width, height = image.size
            if width < 32 or height < 32 or width * height > MAX_PIXELS:
                raise HTTPException(413, "Dimensiones de imagen no admitidas.")
            image.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(400, "El archivo no contiene una imagen válida.")
    return raw, (width, height)


def run_model(kind: str, raw: bytes) -> dict[str, Any]:
    session = MODELS[kind]
    if session is None:
        raise HTTPException(503, "El modelo validado todavía no está instalado.")
    # Model-specific preprocessing and label mapping must be added together with
    # a reviewed model card. Never guess the input tensor or class labels.
    raise HTTPException(501, "Modelo cargado, pero falta su adaptador de preprocesamiento y etiquetas revisado.")


async def identify(kind: str, upload: UploadFile, observations: str | None = None) -> dict[str, Any]:
    raw, dimensions = await read_image(upload)
    if observations:
        if len(observations) > 4000:
            raise HTTPException(413, "Las observaciones superan el límite permitido.")
        try:
            parsed = json.loads(observations)
        except json.JSONDecodeError:
            raise HTTPException(400, "El campo observations debe ser JSON válido.")
        if not isinstance(parsed, dict):
            raise HTTPException(400, "El campo observations debe ser un objeto JSON.")
    try:
        await asyncio.wait_for(semaphore.acquire(), timeout=QUEUE_WAIT)
    except TimeoutError:
        raise HTTPException(429, "El sistema está ocupado. Inténtalo de nuevo más tarde.")
    try:
        result = await run_in_threadpool(run_model, kind, raw)
        return {"discipline": kind, "image_dimensions": dimensions, "result": result,
                "review_required": True, "model_status": "experimental"}
    finally:
        semaphore.release()


@app.post("/v1/identify/mineral")
async def identify_mineral(image: UploadFile = File(...), observations: str | None = None) -> dict[str, Any]:
    return await identify("mineral", image, observations)


@app.post("/v1/identify/plant")
async def identify_plant(image: UploadFile = File(...)) -> dict[str, Any]:
    return await identify("plant", image)
