# Troubleshooting Guide — Project 02

## 1. `Error: Unsupported argument "use_lockfile"`
- **Cause:** Terraform version is older than `1.10.0`.
- **Fix:** Upgrade Terraform to `1.10+` (this project targets `>= 1.10.0`).

## 2. `Error acquiring the state lock`
- **Cause:** Another `terraform apply` is running, or a previous run crashed leaving a `.tflock` file in S3.
- **Fix:** First confirm no teammate or CI job is running. Only then run `terraform force-unlock <LOCK_ID>`.

## 3. `BucketAlreadyExists` during `./scripts/deploy.sh` bootstrap
- **Cause:** S3 bucket names are globally unique across all AWS accounts.
- **Fix:** Choose a unique name including your initials or account ID suffix.

## 4. ALB targets stay `unhealthy`
- **Cause:** `user_data` failed, app crashed, or security group blocked port `8080`.
- **Fix:** Connect via AWS SSM Session Manager (`aws ssm start-session --target <instance-id>`) and inspect `/var/log/cloud-init-output.log` and `sudo journalctl -u webapp`.

## 5. `prevent_destroy` blocks deleting bootstrap state bucket
- **Cause:** Intentional safeguard in `bootstrap/main.tf` so you never accidentally wipe remote state for active infrastructure.
- **Fix:** Only remove the bucket after all environments (`dev`, `prod`) are destroyed and emptied.
