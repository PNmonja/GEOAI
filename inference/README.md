# OQTHERA Hybrid AI — foundation

This service is the optional self-hosted inference tier. The website remains static/offline-first and must not require this service for navigation, catalogues, or local observation records.

## Target architecture

1. **On-device tier:** browser loads a versioned, reviewed TensorFlow.js model when one exists. It can run without a network connection after the model assets have been cached.
2. **Self-hosted tier:** this FastAPI service accepts bounded image uploads and runs versioned ONNX models on the operator's own machine/server. It is an optional higher-capacity path.
3. **No mandatory third-party inference:** no Railway, Pl@ntNet, or external AI endpoint is required by this design.
4. **No automatic model publication:** model files are not included and inference deliberately returns 503 until a reviewed model is installed.

## Run locally

Requires Python 3.11+ and Docker Compose.

```bash
docker compose -f inference/compose.yml up --build
```

The API listens on `http://127.0.0.1:8080`. Check `/health` and `/ready`. Bind to localhost for development. Do not expose it to the public internet until TLS, authentication, shared rate limiting, monitoring, backups and abuse controls are configured.

For a non-Docker setup:

```bash
python -m venv .venv
# activate the environment, then:
pip install -r inference/requirements.txt
uvicorn inference.app:app --host 127.0.0.1 --port 8080
```

Place independently evaluated ONNX models at `inference/models/minerals.onnx` and `inference/models/plants.onnx`. Set `OQTHERA_MINERALS_MODEL` and `OQTHERA_PLANTS_MODEL` to override. Model labels and preprocessing must be versioned alongside each model; do not assume the existing experimental mineral trainer exports ONNX.

## API

- `GET /health`: process health only.
- `GET /ready`: reports whether model files loaded.
- `POST /v1/identify/mineral`: multipart image, optional `observations` JSON string.
- `POST /v1/identify/plant`: multipart image.

The API validates MIME, file size and decoded image dimensions. It limits simultaneous inference and rejects excess work with HTTP 429 rather than allowing an unbounded queue. Uploaded images are held in memory only for the request and are not written to disk or retained. The API does not return a fabricated identification: absent model files produce HTTP 503.

## Reliability and scaling

- Bounded upload size (8 MiB), pixel count (20 MP), concurrency and request wait.
- CPU thread limits are configurable; container memory/CPU limits are set in Compose.
- Run one process per container initially. If scaling horizontally, use a reverse proxy/load balancer and a shared rate limiter; in-memory limits are per process.
- For sustained load, add a durable job queue and object storage only with explicit retention, deletion and privacy policies. Do not put an unbounded in-memory queue in front of model inference.
- Health and readiness are separate. A healthy API process can be unready when model files are absent.
- Monitor latency, 429/5xx rates, memory, CPU/GPU utilization, queue saturation and model version.

## Scientific status

The repository currently has no verified mineral image dataset and no trained, externally validated mineral model. There is also no validated plant dataset/model. This service is infrastructure only; it is not an identifier until suitable models pass independent testing. The mineral model's existing seven-class experimental schema does not identify rocks, fossils, or arbitrary minerals. Plant outputs must include alternatives and human-review wording once a validated model is integrated.

Do not infer edible, medicinal, toxic, or safe-to-touch status from image predictions. Never consume a plant based on OQTHERA output.
