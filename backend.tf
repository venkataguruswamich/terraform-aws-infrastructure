# Remote state backend using S3 + native S3 state locking (Terraform >= 1.10).
# Values are supplied dynamically via: terraform init -backend-config=envs/<env>/backend.hcl
#
# Why use_lockfile = true?
# HashiCorp introduced native S3 conditional-write state locking in Terraform 1.10,
# eliminating the need for a separate DynamoDB table while keeping strong locking.
terraform {
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}
