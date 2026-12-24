# Remote State & Native S3 State Locking (`use_lockfile = true`)

## Why Remote State Matters

Terraform tracks real-world cloud resources in a state file (`terraform.tfstate`). Storing it locally on one laptop breaks team collaboration, risks losing state, and can accidentally expose sensitive outputs in Git.

## The Current AWS Terraform Backend Approach (Terraform >= 1.10)

Historically, AWS remote state required **two** resources:
1. An **S3 bucket** to store `terraform.tfstate`
2. A **DynamoDB table** to store locks and prevent two engineers from running `terraform apply` at the same time.

Starting in **Terraform 1.10**, HashiCorp introduced **native S3 state locking** backed by Amazon S3 conditional writes (`If-None-Match`):

```hcl
terraform {
  backend "s3" {
    bucket       = "your-state-bucket"
    key          = "dev/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

### Benefits of `use_lockfile = true`
- **Simpler architecture:** One S3 bucket manages both state and `.tflock` files.
- **Lower operational overhead:** No separate DynamoDB table to create, IAM-scope, monitor, or delete.
- **Strong consistency:** S3 conditional writes atomically prevent concurrent state corruption.

> **Interview Note:** Always know *both* approaches! If asked about legacy setups (Terraform `< 1.10`), explain DynamoDB `LockID` locking; then explain that Terraform `1.10+` supports native S3 locking via `use_lockfile = true`.
