# Interview Questions & Troubleshooting Exercises — Project 02

## Top Interview Questions & Answers

1. **How does S3 state locking work in Terraform 1.10+ compared to older versions?**
   - Terraform 1.10+ supports `use_lockfile = true` directly in the `s3` backend, using S3 conditional writes to create a `.tflock` file atomically—no separate DynamoDB table required. Older versions required a DynamoDB table with partition key `LockID`.

2. **Why enforce `IMDSv2` (`http_tokens = "required"`) on EC2 Launch Templates?**
   - IMDSv1 allows simple unauthenticated GET requests to `169.254.169.254`, making instances vulnerable to SSRF credential theft. IMDSv2 requires a session token obtained via a PUT request with a custom header.

3. **Why use AWS SSM Session Manager instead of opening SSH port 22?**
   - Eliminates public attack surface, removes the need for bastion hosts and `.pem` key distribution, and provides IAM-controlled, CloudTrail-audited shell sessions.

4. **Why separate `bootstrap/` from the root Terraform configuration?**
   - Chicken-and-egg problem: the S3 bucket storing Terraform state must exist *before* the root stack runs `terraform init -backend-config=...`.

5. **How do you prevent Terraform from creating a circular dependency across modules?**
   - Keep shared leaf resources (like the app CloudWatch Log Group) in the root module or a dedicated base module so downstream modules form a clean Directed Acyclic Graph (DAG).

6. **What is the difference between `terraform fmt`, `terraform validate`, `tflint`, and `checkov`/`trivy config`?**
   - `fmt` checks formatting; `validate` checks syntax & internal consistency; `tflint` catches provider-specific mistakes (e.g., invalid instance types); `checkov`/`trivy config` enforce security best practices (encryption, IMDSv2, least privilege).

## Real-World Troubleshooting Exercises

1. **Scenario:** Someone manually edited a security group rule in the AWS Console. How do you detect the drift and reconcile it with Terraform safely?
2. **Scenario:** An ASG instance refresh stalls because new instances fail the ALB `/health` check. How do you inspect the instance via SSM and roll back the Launch Template?
3. **Scenario:** Your teammate ran `Ctrl+C` during `terraform apply` and now CI fails with a state lock error. What exact safety checks do you perform before running `force-unlock`?
4. **Scenario:** Management asks to reduce AWS dev costs by 50%. Which variables in `envs/dev/terraform.tfvars` can you tune without breaking architecture fundamentals?
