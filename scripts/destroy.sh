#!/usr/bin/env bash
set -euo pipefail

ENV_NAME="${1:-dev}"
BACKEND_FILE="envs/${ENV_NAME}/backend.hcl"
VARS_FILE="envs/${ENV_NAME}/terraform.tfvars"

if [[ ! -f "${BACKEND_FILE}" || ! -f "${VARS_FILE}" ]]; then
  echo "ERROR: Missing ${BACKEND_FILE} or ${VARS_FILE}."
  exit 1
fi

read -r -p "DANGER: Destroy ALL AWS resources in '${ENV_NAME}'? Type '${ENV_NAME}' to confirm: " CONFIRM
if [[ "${CONFIRM}" != "${ENV_NAME}" ]]; then
  echo "Confirmation did not match '${ENV_NAME}'. Aborting."
  exit 0
fi

terraform init -reconfigure -backend-config="${BACKEND_FILE}"
if ! terraform destroy -var-file="${VARS_FILE}"; then
  echo ""
  echo "TIP: If destroy failed with 'BucketNotEmpty' on a versioned S3 bucket (when force_destroy_buckets = false),"
  echo "     empty all object versions & delete markers first, then re-run ./scripts/destroy.sh ${ENV_NAME}."
  exit 1
fi
echo "=== Infrastructure destroyed. Remember: bootstrap/ state bucket is kept protected (prevent_destroy = true). ==="
