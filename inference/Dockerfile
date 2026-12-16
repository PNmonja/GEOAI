FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OMP_NUM_THREADS=2
WORKDIR /app
COPY inference/requirements.txt /app/inference/requirements.txt
RUN pip install --no-cache-dir -r /app/inference/requirements.txt
COPY inference /app/inference
RUN mkdir -p /app/inference/models && useradd --create-home --uid 10001 oqthera
USER 10001
EXPOSE 8080
CMD ["uvicorn", "inference.app:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1"]
