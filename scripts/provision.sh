#!/usr/bin/env bash
set -euo pipefail

ENV_NAME="${1:-dev}"
BACKEND_FILE="envs/${ENV_NAME}/backend.hcl"
VARS_FILE="envs/${ENV_NAME}/terraform.tfvars"

if [[ ! -f "${BACKEND_FILE}" || ! -f "${VARS_FILE}" ]]; then
  echo "ERROR: Missing ${BACKEND_FILE} or ${VARS_FILE}."
  echo "Copy from the .example templates and fill in your values first."
  exit 1
fi

echo "=== Initializing Terraform backend for '${ENV_NAME}' ==="
terraform init -reconfigure -backend-config="${BACKEND_FILE}"

echo "=== Formatting & validating ==="
terraform fmt -check -recursive
terraform validate

echo "=== Generating execution plan ==="
terraform plan -var-file="${VARS_FILE}" -out="tfplan-${ENV_NAME}"

read -r -p "Apply this plan to '${ENV_NAME}'? (yes/no): " CONFIRM
if [[ "${CONFIRM}" != "yes" ]]; then
  echo "Aborted. Plan saved at tfplan-${ENV_NAME}."
  exit 0
fi

terraform apply "tfplan-${ENV_NAME}"
rm -f "tfplan-${ENV_NAME}"

echo "=== Outputs ==="
terraform output
