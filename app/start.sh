#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
DEMO_MODE="${DEMO_MODE:-true}"

echo "=================================================="
echo "  cloude-ops Multi-Cloud Command Center Launcher  "
echo "=================================================="

cleanup() {
  echo ""
  echo "Shutting down cloude-ops services..."
  [[ -n "${BACKEND_PID:-}" ]] && kill "${BACKEND_PID}" 2>/dev/null || true
  [[ -n "${FRONTEND_PID:-}" ]] && kill "${FRONTEND_PID}" 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM

# 1. Backend setup & launch
echo "[1/2] Starting FastAPI backend on http://localhost:${BACKEND_PORT} (DEMO_MODE=${DEMO_MODE})..."
cd "${ROOT_DIR}/backend"
if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
pip install -q -r requirements.txt
DEMO_MODE="${DEMO_MODE}" uvicorn main:app --host 0.0.0.0 --port "${BACKEND_PORT}" --reload &
BACKEND_PID=$!

# 2. Frontend setup & launch
echo "[2/2] Starting React/Vite frontend on http://localhost:${FRONTEND_PORT}..."
cd "${ROOT_DIR}/frontend"
if [[ ! -d node_modules ]]; then
  npm install
fi
npm run dev -- --host 0.0.0.0 --port "${FRONTEND_PORT}" &
FRONTEND_PID=$!

echo ""
echo "  Dashboard: http://localhost:${FRONTEND_PORT}"
echo "  API Docs : http://localhost:${BACKEND_PORT}/docs"
echo "  Press Ctrl+C to stop both services."
echo ""

wait
