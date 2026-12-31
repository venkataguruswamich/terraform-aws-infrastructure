#!/usr/bin/env bash
set -euo pipefail

# Unified deployment script:
#   1. Auto-bootstraps remote state S3 bucket (if missing)
#   2. Initializes Terraform, checks fmt/validate & builds plan
#   3. Applies after interactive yes/no confirmation
#   4. Builds React 18 frontend + packages FastAPI backend & uploads to S3 assets bucket
#
# Usage: ./scripts/deploy.sh [dev|prod]

ENV_NAME="${1:-dev}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

BACKEND_FILE="envs/${ENV_NAME}/backend.hcl"
VARS_FILE="envs/${ENV_NAME}/terraform.tfvars"
PLAN_FILE="tfplan-${ENV_NAME}"

if [[ ! -f "${BACKEND_FILE}" || ! -f "${VARS_FILE}" ]]; then
  echo "ERROR: Missing ${BACKEND_FILE} or ${VARS_FILE}."
  echo "Copy from envs/${ENV_NAME}/*.example and fill in your values first."
  exit 1
fi

extract_hcl_value() {
  local key="$1"
  local file="$2"
  grep -E "^[[:space:]]*${key}[[:space:]]*=" "${file}" | head -n1 | sed -E 's/^[^=]*=[[:space:]]*"?([^"#]+)"?.*/\1/' | xargs
}

STATE_BUCKET="$(extract_hcl_value "bucket" "${BACKEND_FILE}")"
AWS_REGION="$(extract_hcl_value "region" "${BACKEND_FILE}")"
AWS_REGION="${AWS_REGION:-ap-south-1}"

if [[ -z "${STATE_BUCKET}" || "${STATE_BUCKET}" == *"replace-with"* ]]; then
  echo "ERROR: Set a valid globally unique bucket name in ${BACKEND_FILE} before deploying."
  exit 1
fi

echo "=== 1. Checking remote state S3 bucket: ${STATE_BUCKET} (${AWS_REGION}) ==="
if ! aws s3api head-bucket --bucket "${STATE_BUCKET}" --region "${AWS_REGION}" 2>/dev/null; then
  echo "State bucket not found. Bootstrapping via bootstrap/ ..."
  (
    cd bootstrap
    terraform init
    terraform apply -auto-approve \
      -var="state_bucket_name=${STATE_BUCKET}" \
      -var="aws_region=${AWS_REGION}"
  )
else
  echo "State bucket '${STATE_BUCKET}' already exists."
fi

echo "=== 2. Initializing Terraform backend for '${ENV_NAME}' ==="
terraform init -reconfigure -backend-config="${BACKEND_FILE}"

echo "=== 3. Formatting & validating ==="
terraform fmt -check -recursive
terraform validate

echo "=== 4. Generating execution plan ==="
terraform plan -var-file="${VARS_FILE}" -out="${PLAN_FILE}"

read -r -p "Apply this plan to '${ENV_NAME}'? (yes/no): " CONFIRM
if [[ "${CONFIRM}" != "yes" ]]; then
  echo "Aborted. Plan saved at ${PLAN_FILE}."
  exit 0
fi

terraform apply "${PLAN_FILE}"
rm -f "${PLAN_FILE}"

ASSETS_BUCKET="$(terraform output -raw assets_bucket_name 2>/dev/null || true)"
if [[ -n "${ASSETS_BUCKET}" ]]; then
  echo "=== 5. Building & uploading cloude-ops app bundle to s3://${ASSETS_BUCKET}/releases/cloude-ops-latest.tar.gz ==="
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "${STAGE_DIR}"' EXIT

  (
    cd "${ROOT_DIR}/app/frontend"
    if [[ -f package-lock.json ]]; then
      npm ci --no-audit --no-fund
    else
      npm install --no-audit --no-fund
    fi
    npm run build
  )

  mkdir -p "${STAGE_DIR}/bundle/static"
  cp "${ROOT_DIR}/app/backend/main.py" "${STAGE_DIR}/bundle/"
  cp "${ROOT_DIR}/app/backend/requirements.txt" "${STAGE_DIR}/bundle/"
  cp -r "${ROOT_DIR}/app/frontend/dist/"* "${STAGE_DIR}/bundle/static/"
  tar -czf "${STAGE_DIR}/cloude-ops-latest.tar.gz" -C "${STAGE_DIR}/bundle" .

  aws s3 cp "${STAGE_DIR}/cloude-ops-latest.tar.gz" \
    "s3://${ASSETS_BUCKET}/releases/cloude-ops-latest.tar.gz" \
    --region "${AWS_REGION}"
fi

echo "=== 6. Outputs ==="
terraform output
