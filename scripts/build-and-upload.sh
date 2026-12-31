#!/usr/bin/env bash
set -euo pipefail

# Build React 18 frontend + package FastAPI backend and upload to private S3 assets bucket.
# Usage: ./scripts/build-and-upload.sh [assets-bucket-name] [aws-profile] [aws-region]

BUCKET_NAME="${1:-}"
AWS_PROFILE_NAME="${2:-${AWS_PROFILE:-terraform-proc}}"
AWS_REGION_NAME="${3:-ap-south-1}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGE_DIR="$(mktemp -d)"
ARCHIVE_PATH="${STAGE_DIR}/cloude-ops-latest.tar.gz"

cleanup() {
  rm -rf "${STAGE_DIR}"
}
trap cleanup EXIT

if [[ -z "${BUCKET_NAME}" ]]; then
  BUCKET_NAME="$(cd "${ROOT_DIR}" && terraform output -raw assets_bucket_name)"
fi

echo "=== 1. Building React 18 + Vite frontend ==="
cd "${ROOT_DIR}/app/frontend"
if [[ -f package-lock.json ]]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi
npm run build

echo "=== 2. Packaging cloude-ops backend + static frontend ==="
mkdir -p "${STAGE_DIR}/bundle/static"
cp "${ROOT_DIR}/app/backend/main.py" "${STAGE_DIR}/bundle/"
cp "${ROOT_DIR}/app/backend/requirements.txt" "${STAGE_DIR}/bundle/"
cp -r "${ROOT_DIR}/app/frontend/dist/"* "${STAGE_DIR}/bundle/static/"
tar -czf "${ARCHIVE_PATH}" -C "${STAGE_DIR}/bundle" .

echo "=== 3. Uploading bundle to s3://${BUCKET_NAME}/releases/cloude-ops-latest.tar.gz ==="
aws s3 cp "${ARCHIVE_PATH}" "s3://${BUCKET_NAME}/releases/cloude-ops-latest.tar.gz" \
  --region "${AWS_REGION_NAME}" \
  --profile "${AWS_PROFILE_NAME}"

echo "=== Done! Bundle uploaded cleanly to s3://${BUCKET_NAME}/releases/cloude-ops-latest.tar.gz ==="
