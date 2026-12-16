#!/usr/bin/env python3
"""Descarga candidatos licenciados de Commons a una carpeta local y los registra como pendientes.

Uso:
  python scripts/download_commons_candidates.py candidatos.csv
  python scripts/download_commons_candidates.py candidatos.csv --max-images 40

No valida la identificación mineralógica. Nunca marca imágenes como verified.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "data" / "image_manifest.csv"
MAX_BYTES = 20 * 1024 * 1024
ALLOWED_CLASSES = {
    "MIN-001", "MIN-002", "MIN-003", "MIN-004",
    "MIN-005", "MIN-006", "OTHER-000",
}
FIELDS = [
    "image_id", "sample_id", "class_id", "scientific_name",
    "determination_source", "determined_by", "review_status", "locality",
    "image_path", "photographer", "license", "attribution", "source_url",
    "view", "lighting", "background", "condition", "split", "sha256", "notes",
]
LICENSE_PREFIXES = (
    "cc0", "public domain", "cc by 4", "cc by-sa 4",
    "cc by 3", "cc by-sa 3",
)


def license_allowed(value: str) -> bool:
    normalized = " ".join((value or "").lower().split())
    return normalized == "cc0" or normalized == "public domain mark" or any(
        normalized == prefix or normalized.startswith(prefix + " ")
        for prefix in LICENSE_PREFIXES
    )


def image_extension(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return ".gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def safe_image_url(value: str) -> bool:
    parsed = urllib.parse.urlparse(value or "")
    return parsed.scheme == "https" and parsed.hostname in {
        "upload.wikimedia.org", "commons.wikimedia.org"
    }


def download_image(url: str) -> tuple[bytes, str]:
    if not safe_image_url(url):
        raise ValueError("URL fuera de los dominios oficiales de Wikimedia Commons")
    request = urllib.request.Request(
        url, headers={"User-Agent": "OQTHERA/0.1 (educational image curation)"}
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        content_type = response.headers.get("Content-Type", "").lower()
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("archivo superior a 20 MB")
    if not content_type.startswith("image/"):
        raise ValueError("el servidor no ha devuelto un tipo image/*")
    extension = image_extension(data)
    if not extension:
        raise ValueError("formato no reconocido; solo se aceptan JPEG, PNG, GIF y WebP")
    return data, extension


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidates_csv", type=Path)
    parser.add_argument("--max-images", type=int, default=60)
    args = parser.parse_args()
    if args.max_images < 1 or args.max_images > 250:
        parser.error("--max-images debe estar entre 1 y 250")
    if not args.candidates_csv.is_file():
        print(f"ERROR: no existe {args.candidates_csv}", file=sys.stderr)
        return 2
    if not MANIFEST.is_file():
        print(f"ERROR: no existe {MANIFEST}", file=sys.stderr)
        return 2

    with args.candidates_csv.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if not {"image_id", "class_id", "scientific_name", "image_url",
                "source_url", "photographer", "license", "attribution"}.issubset(
                    reader.fieldnames or []
                ):
            print("ERROR: CSV de candidatos incompleto. Exporta el CSV desde el banco visual actualizado.", file=sys.stderr)
            return 2
        candidates = list(reader)

    with MANIFEST.open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        existing = list(reader)
        if reader.fieldnames != FIELDS:
            print("ERROR: el manifiesto tiene un esquema distinto al esperado.", file=sys.stderr)
            return 2

    known_ids = {row["image_id"] for row in existing}
    added, skipped, errors = 0, 0, []
    for candidate in candidates:
        if added >= args.max_images:
            break
        image_id = str(candidate.get("image_id", "")).strip()
        class_id = str(candidate.get("class_id", "")).strip()
        license_name = str(candidate.get("license", "")).strip()
        if not image_id or image_id in known_ids:
            skipped += 1
            continue
        if class_id not in ALLOWED_CLASSES or not license_allowed(license_name):
            errors.append(f"{image_id}: clase o licencia no admitida")
            continue
        try:
            data, extension = download_image(str(candidate.get("image_url", "")).strip())
            digest = hashlib.sha256(data).hexdigest()
            target_dir = ROOT / "data" / "images" / "pending" / class_id
            target_dir.mkdir(parents=True, exist_ok=True)
            filename = re.sub(r"[^A-Za-z0-9_-]", "_", image_id) + extension
            target = target_dir / filename
            if target.exists():
                skipped += 1
                continue
            target.write_bytes(data)
            relative = target.relative_to(ROOT).as_posix()
            row = {
                "image_id": image_id,
                "sample_id": "PENDING-" + image_id,
                "class_id": class_id,
                "scientific_name": candidate.get("scientific_name", ""),
                "determination_source": "PENDIENTE: confirmar con bibliografía mineralógica",
                "determined_by": "PENDIENTE_REVISION_HUMANA",
                "review_status": "pending",
                "locality": "unknown",
                "image_path": relative,
                "photographer": candidate.get("photographer", ""),
                "license": license_name,
                "attribution": candidate.get("attribution", ""),
                "source_url": candidate.get("source_url", ""),
                "view": "unknown",
                "lighting": "unknown",
                "background": "unknown",
                "condition": "unknown",
                "split": "",
                "sha256": digest,
                "notes": "Descargada como candidata. sample_id provisional; agrupar vistas del mismo ejemplar y verificar antes de entrenar.",
            }
            existing.append(row)
            known_ids.add(image_id)
            added += 1
        except (ValueError, OSError, urllib.error.URLError) as exc:
            errors.append(f"{image_id}: {exc}")

    with MANIFEST.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(existing)

    print(f"Candidatos leídos: {len(candidates)}")
    print(f"Descargados y registrados como pending: {added}")
    print(f"Omitidos/duplicados: {skipped}")
    print(f"Errores: {len(errors)}")
    for error in errors:
        print("ERROR:", error)
    print("IMPORTANTE: ninguna imagen queda verificada ni se incluye en entrenamiento automáticamente.")
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
