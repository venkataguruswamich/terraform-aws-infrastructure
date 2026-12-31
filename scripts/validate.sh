#!/usr/bin/env bash
set -euo pipefail

echo "=== 1. Running cloude-ops backend unit & contract tests ==="
(cd app/backend && python3 -m unittest -v)

echo "=== 2. Checking Terraform formatting ==="
terraform fmt -check -recursive

echo "=== 3. Validating root Terraform configuration (backend disabled) ==="
terraform init -backend=false -input=false >/dev/null
terraform validate

echo "=== 4. Validating bootstrap Terraform configuration ==="
(cd bootstrap && terraform init -backend=false -input=false >/dev/null && terraform validate)

if command -v tflint >/dev/null 2>&1; then
  echo "=== 5. Running tflint ==="
  tflint --init
  tflint --recursive
else
  echo "INFO: tflint not installed; skipping."
fi

echo "=== Validation PASSED ==="
