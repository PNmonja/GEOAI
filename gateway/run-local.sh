#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
export OLLAMA_HOST="127.0.0.1:11434"

if ! command -v ollama >/dev/null 2>&1; then
  echo "Ollama is required. Install it before starting OQTHERA." >&2
  exit 1
fi

ollama serve &
ollama_pid=$!
api_pid=""

cleanup() {
  if [[ -n "$api_pid" ]] && kill -0 "$api_pid" 2>/dev/null; then
    kill "$api_pid" 2>/dev/null || true
    wait "$api_pid" 2>/dev/null || true
  fi
  if kill -0 "$ollama_pid" 2>/dev/null; then
    kill "$ollama_pid" 2>/dev/null || true
    wait "$ollama_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

ready=false
for _ in $(seq 1 60); do
  if ! kill -0 "$ollama_pid" 2>/dev/null; then
    echo "Ollama failed to start. Check whether port 11434 is already in use." >&2
    exit 1
  fi
  if curl --silent --fail http://127.0.0.1:11434/api/tags >/dev/null; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "Ollama did not become ready on 127.0.0.1:11434." >&2
  exit 1
fi

exec_command=(uvicorn main:app --host "${OQTHERA_BIND_HOST:-0.0.0.0}" --port "${PORT:-8000}" --workers 1 --limit-concurrency 512 --backlog 1024)
"${exec_command[@]}" &
api_pid=$!
wait "$api_pid"
