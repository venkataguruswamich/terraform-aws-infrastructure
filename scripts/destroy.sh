#!/usr/bin/env bash
set -euo pipefail

# Safely destroys an environment while keeping the bootstrap/ remote state bucket protected.
# Automatically empties versioned S3 assets/ALB-logs buckets to prevent BucketNotEmpty errors.
#
# Usage: ./scripts/destroy.sh [dev|prod]

ENV_NAME="${1:-dev}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

BACKEND_FILE="envs/${ENV_NAME}/backend.hcl"
VARS_FILE="envs/${ENV_NAME}/terraform.tfvars"

if [[ ! -f "${BACKEND_FILE}" || ! -f "${VARS_FILE}" ]]; then
  echo "ERROR: Missing ${BACKEND_FILE} or ${VARS_FILE}."
  exit 1
fi

extract_hcl_value() {
  local key="$1"
  local file="$2"
  grep -E "^[[:space:]]*${key}[[:space:]]*=" "${file}" | head -n1 | sed -E 's/^[^=]*=[[:space:]]*"?([^"#]+)"?.*/\1/' | xargs
}

AWS_REGION="$(extract_hcl_value "region" "${BACKEND_FILE}")"
AWS_REGION="${AWS_REGION:-ap-south-1}"

read -r -p "DANGER: Destroy ALL AWS resources in '${ENV_NAME}'? Type '${ENV_NAME}' to confirm: " CONFIRM
if [[ "${CONFIRM}" != "${ENV_NAME}" ]]; then
  echo "Confirmation did not match '${ENV_NAME}'. Aborting."
  exit 0
fi

terraform init -reconfigure -backend-config="${BACKEND_FILE}"

empty_versioned_bucket() {
  local bucket="$1"
  if [[ -z "${bucket}" ]]; then
    return 0
  fi
  if ! aws s3api head-bucket --bucket "${bucket}" --region "${AWS_REGION}" 2>/dev/null; then
    return 0
  fi

  echo "Emptying all versions & delete markers in s3://${bucket} ..."
  python3 - "${bucket}" "${AWS_REGION}" <<'PYEOF'
import json, subprocess, sys

bucket, region = sys.argv[1], sys.argv[2]
while True:
    raw = subprocess.check_output([
        "aws", "s3api", "list-object-versions",
        "--bucket", bucket, "--region", region, "--output", "json"
    ]).decode()
    data = json.loads(raw)
    objs = []
    for section in ("Versions", "DeleteMarkers"):
        for item in data.get(section, []):
            objs.append({"Key": item["Key"], "VersionId": item["VersionId"]})
    if not objs:
        break
    # Delete in batches of up to 1000
    for i in range(0, len(objs), 1000):
        payload = json.dumps({"Objects": objs[i:i + 1000], "Quiet": True})
        subprocess.check_call([
            "aws", "s3api", "delete-objects",
            "--bucket", bucket, "--region", region, "--delete", payload
        ])
    if not data.get("IsTruncated"):
        break
print(f"Bucket s3://{bucket} is now empty.")
PYEOF
}

ASSETS_BUCKET="$(terraform output -raw assets_bucket_name 2>/dev/null || true)"
ALB_LOGS_BUCKET="$(terraform output -raw alb_access_logs_bucket_name 2>/dev/null || true)"

empty_versioned_bucket "${ASSETS_BUCKET}"
empty_versioned_bucket "${ALB_LOGS_BUCKET}"

terraform destroy -var-file="${VARS_FILE}"
echo "=== Infrastructure destroyed. Remember: bootstrap/ state bucket is kept protected (prevent_destroy = true). ==="
