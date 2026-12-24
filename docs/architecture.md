# Architecture Deep Dive — Multi-Tier AWS Infrastructure

## Tier Separation

1. **Edge / Load Balancing Tier (`modules/alb`):** Sits in public subnets across two Availability Zones. Only accepts traffic on port `80` (or `443` with ACM cert + automatic HTTP→HTTPS 301 redirect) and forwards strictly to the app target group.
2. **Compute Tier (`modules/compute`):** Auto Scaling Group running Amazon Linux 2023 instances behind the ALB. Enforces IMDSv2 (`http_tokens = "required"`), encrypted `gp3` EBS volumes, and rolling instance refreshes (`min_healthy_percentage = 50`).
3. **Storage & Observability Tier (`modules/s3-assets`, `modules/monitoring`):** Private versioned TLS-only S3 bucket, VPC Flow Logs, EC2 application logs via CloudWatch Agent, overview dashboard, and alarms for ALB 5xx spikes, unhealthy targets, and high CPU.

## Security Design Choices

- **Zero SSH Port 22:** Shell access uses AWS Systems Manager (SSM) Session Manager via `AmazonSSMManagedInstanceCore`.
- **Locked Default Security Group:** `aws_default_security_group` removes all default rules inside the custom VPC.
- **No Circular Dependencies:** The application CloudWatch Log Group is created at the root module so `iam`, `compute`, and `monitoring` form a clean DAG.
- **Environment Isolation:** `dev` and `prod` use separate state keys (`dev/terraform.tfstate` and `prod/terraform.tfstate`) and separate `.tfvars` files.
