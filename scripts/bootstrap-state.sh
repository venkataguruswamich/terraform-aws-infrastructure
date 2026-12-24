#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <globally-unique-tfstate-bucket-name> [aws-region]"
  exit 1
fi

BUCKET_NAME="$1"
AWS_REGION="${2:-ap-south-1}"

echo "=== Bootstrapping remote state S3 bucket: ${BUCKET_NAME} (${AWS_REGION}) ==="
cd bootstrap
terraform init
terraform apply \
  -var="state_bucket_name=${BUCKET_NAME}" \
  -var="aws_region=${AWS_REGION}"

echo ""
echo "Next steps:"
echo "  1. cp envs/dev/backend.hcl.example envs/dev/backend.hcl"
echo "  2. Update bucket = \"${BUCKET_NAME}\" inside envs/dev/backend.hcl"
echo "  3. cp envs/dev/terraform.tfvars.example envs/dev/terraform.tfvars"
echo "  4. ./scripts/provision.sh dev"
