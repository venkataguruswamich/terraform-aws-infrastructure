#!/usr/bin/env bash
set -euo pipefail

# Unified validation & DevSecOps security scan script.
# Usage: ./scripts/check.sh

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

echo "=== 1. Running cloude-ops backend unit & contract tests ==="
(cd app/backend && python3 -m unittest -v)

echo "=== 2. Checking Terraform formatting ==="
terraform fmt -check -recursive

echo "=== 3. Validating root Terraform configuration (backend disabled) ==="
if [[ -f .terraform/terraform.tfstate ]]; then
  terraform validate
else
  terraform init -backend=false -input=false >/dev/null
  terraform validate
fi

echo "=== 4. Validating bootstrap Terraform configuration ==="
if [[ -d bootstrap/.terraform ]]; then
  (cd bootstrap && terraform validate)
else
  (cd bootstrap && terraform init -backend=false -input=false >/dev/null && terraform validate)
fi

if command -v tflint >/dev/null 2>&1; then
  echo "=== 5. Running TFLint ==="
  tflint --init
  tflint --recursive
else
  echo "INFO: tflint not installed; skipping."
fi

if command -v gitleaks >/dev/null 2>&1; then
  echo "=== 6. Running Gitleaks secret scan ==="
  gitleaks detect --source . --config .gitleaks.toml --no-banner --redact
else
  echo "INFO: gitleaks not installed; skipping."
fi

if command -v trivy >/dev/null 2>&1; then
  echo "=== 7. Running Trivy IaC & Dockerfile scan ==="
  trivy config --severity HIGH,CRITICAL --exit-code 1 .
else
  echo "INFO: trivy not installed; skipping."
fi

if command -v checkov >/dev/null 2>&1; then
  echo "=== 8. Running Checkov Terraform policy scan ==="
  checkov --config-file .checkov.yaml -d .
else
  echo "INFO: checkov not installed; skipping."
fi

echo "=== All checks & security scans PASSED ==="
