#!/usr/bin/env bash
set -euo pipefail

if command -v gitleaks >/dev/null 2>&1; then
  echo "=== Gitleaks secret scan ==="
  gitleaks detect --source . --config .gitleaks.toml --no-banner --redact
else
  echo "WARN: gitleaks not installed."
fi

if command -v trivy >/dev/null 2>&1; then
  echo "=== Trivy IaC config scan ==="
  trivy config --severity HIGH,CRITICAL --exit-code 1 .
else
  echo "WARN: trivy not installed."
fi

if command -v checkov >/dev/null 2>&1; then
  echo "=== Checkov Terraform scan ==="
  checkov --config-file .checkov.yaml -d .
else
  echo "WARN: checkov not installed."
fi
