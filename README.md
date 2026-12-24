# Project 02: Infrastructure as Code with Terraform

A complete, modular, multi-tier **AWS infrastructure** provisioned with **Terraform >= 1.10**, featuring a custom multi-AZ VPC, public/private subnets, Internet Gateway, optional NAT Gateway, Application Load Balancer, Auto Scaling EC2 compute with IMDSv2 and SSM Session Manager, least-privilege IAM & Security Groups, S3 asset bucket, **S3 remote state with native S3 lockfiles (`use_lockfile = true`)**, CloudWatch monitoring/logs/alarms, security scanning configs, and a working Python web application with automated tests and Docker support.

---

## 1. Project Introduction & Business Use Case

Manually clicking through the AWS Console causes configuration drift, security mistakes, and unreproducible environments. This project replaces manual setup with version-controlled, reusable **Terraform modules** so you can spin up identical `dev` and `prod` multi-tier environments safely and tear them down cleanly to stop billing.

---

## 2. Architecture Diagram

```mermaid
flowchart TB
    Internet["Internet Users"] --> ALB["Application Load Balancer\n(Public Subnets, Multi-AZ)"]

    subgraph VPC["Custom VPC (e.g., 10.10.0.0/16)"]
        IGW["Internet Gateway"]
        subgraph Public["Public Subnets (AZ-a, AZ-b)"]
            ALB
            NAT["Optional NAT Gateway\n(prod: true | dev: false)"]
        end
        subgraph Private["Private Subnets (AZ-a, AZ-b)"]
            ASG["Auto Scaling Group (EC2 AL2023)\nIMDSv2 + SSM + Python App :8080"]
        end
    end

    ALB -->|"Port 8080 ONLY\n(SG-to-SG Rule)"| ASG
    ASG -->|"HTTPS"| S3["Private S3 Assets Bucket"]
    ASG -->|"Logs & Metrics"| CW["CloudWatch Logs, Alarms & Dashboard"]
    VPC -->|"VPC Flow Logs"| CW
    TF["Terraform >= 1.10"] -.->|"Remote State +\nuse_lockfile = true"| TFS3["S3 State Bucket (Versioned & Encrypted)"]
```

> **Cost-Saving Dev Mode:** When `enable_nat_gateway = false` (default in `dev`), instances run in public subnets with **no public SSH port** (only port `8080` from the ALB SG) so you avoid the ~$32/month NAT Gateway charge while learning. Set `enable_nat_gateway = true` in `prod` to place EC2 inside private subnets behind NAT.

---

## 3. Why Each Tool & AWS Service Is Required

| Component | Role | Why It Matters |
| --- | --- | --- |
| **Terraform >= 1.10** | Infrastructure as Code | Declarative plans, diffs, modules, and native S3 state locking (`use_lockfile = true`) |
| **S3 Remote Backend** | Centralized state & lockfile | Enables team collaboration with encryption, versioning, and lock safety (no DynamoDB needed!) |
| **VPC + Subnets + IGW/NAT** | Isolated network layer | Separates public load balancing from private compute across 2 AZs |
| **Security Groups** | Stateful instance firewall | Enforces least privilege (ALB -> App `:8080` only; zero port `22`!) |
| **ALB + Target Group** | Layer 7 HTTP/HTTPS load balancer | Distributes traffic, checks `/health`, handles zero-downtime instance refreshes |
| **EC2 Launch Template + ASG** | Self-healing compute tier | Enforces IMDSv2, encrypted gp3 EBS, and CPU target-tracking autoscaling |
| **IAM Role & SSM** | Passwordless server identity | Grants scoped S3/CloudWatch access + shell access via SSM Session Manager |
| **CloudWatch** | Observability & alerting | Stores VPC Flow Logs, app logs, dashboards, and 5xx/unhealthy/CPU alarms |

---

## 4. Prerequisites (Ubuntu Linux)

- Git, curl, Python 3.11+, Docker Engine (for local app testing)
- Terraform `>= 1.10.0` (tested with `v1.15.3`)
- AWS CLI v2 (only required to deploy to AWS)
- Optional security linters: `tflint`, `trivy`, `checkov`, `gitleaks`

---

## 5. Quick Start (Local Validation First — Zero AWS Cost)

```bash
git clone https://github.com/venkataguruswamich/terraform-aws-infrastructure.git
cd terraform-aws-infrastructure

chmod +x scripts/*.sh

# 1. Run sample app unit tests + Terraform fmt & validate (no AWS credentials needed!)
./scripts/validate.sh

# 2. Optional: run the sample web app locally with Docker Compose
cp .env.example .env
docker compose up --build -d
curl -s http://localhost:8080/health
curl -s http://localhost:8080/info
docker compose down
```

---

## 6. Deploying to AWS (Step by Step)

### Step 1: Authenticate to AWS (never commit keys!)
```bash
aws sso login   # or configure IAM role / short-lived env vars
aws sts get-caller-identity
```

### Step 2: Bootstrap the Remote State S3 Bucket (once per AWS account)
```bash
./scripts/bootstrap-state.sh my-unique-tfstate-bucket-2026 ap-south-1
```

### Step 3: Configure Your Environment
```bash
cp envs/dev/backend.hcl.example envs/dev/backend.hcl
cp envs/dev/terraform.tfvars.example envs/dev/terraform.tfvars
# Edit envs/dev/backend.hcl with your actual state bucket name
```

### Step 4: Provision Infrastructure
```bash
./scripts/provision.sh dev
```

### Step 5: Test the Live ALB Endpoint
```bash
ALB_URL=$(terraform output -raw app_url)
curl -s "${ALB_URL}/health"
curl -s "${ALB_URL}/info"
```

### Step 6: Destroy Infrastructure (Stop Billing!)
```bash
./scripts/destroy.sh dev
```

---

## 7. Estimated AWS Cost (`ap-south-1`)

| Resource | `dev` (lab) | `prod` (HA) |
| --- | --- | --- |
| Application Load Balancer | ~$0.025/hr (~$18/mo) | ~$18–25/mo |
| EC2 (`1 × t3.micro` dev / `2 × t3.small` prod) | Free tier / ~$8/mo | ~$30/mo |
| NAT Gateway (`dev: off`, `prod: 1`) | **$0/mo** | ~$32/mo + data |
| S3 state + assets + CloudWatch Logs | < $1/mo | ~$1–5/mo |

> **Cost Tip:** A 2-hour `dev` lab session costs **less than $0.10** if you run `./scripts/destroy.sh dev` right after practicing.

---

## 8. Repository Structure

```text
terraform-aws-infrastructure/
├── versions.tf, backend.tf, providers.tf, locals.tf, variables.tf, main.tf, outputs.tf
├── bootstrap/                  # Creates versioned, encrypted S3 state bucket
├── modules/
│   ├── vpc/                    # Custom VPC, subnets, IGW, optional NAT, Flow Logs
│   ├── security-groups/        # Least-privilege ALB & App SGs (no SSH port 22)
│   ├── iam/                    # Least-privilege EC2 role (SSM + scoped S3 + CW Logs)
│   ├── s3-assets/              # Private encrypted versioned assets bucket
│   ├── alb/                    # ALB, Target Group, HTTP + optional HTTPS redirect
│   ├── compute/                # Launch Template (IMDSv2), ASG, user_data, CPU scaling
│   └── monitoring/             # CloudWatch Dashboard, Alarms, optional SNS topic
├── envs/
│   ├── dev/                    # backend.hcl.example & terraform.tfvars.example
│   └── prod/                   # backend.hcl.example & terraform.tfvars.example
├── app/                        # Working Python web app + unit tests + Dockerfile
├── scripts/                    # bootstrap-state, validate, provision, destroy, security-scan
├── .tflint.hcl, .checkov.yaml, .gitleaks.toml
├── .github/workflows/terraform-ci.yml
└── docs/                       # Architecture, remote state locking, troubleshooting, interviews
```

---

## 9. Further Learning

- [Architecture Deep Dive](docs/architecture.md)
- [Remote State & Native S3 Locking Explained](docs/remote-state-locking.md)
- [Troubleshooting Guide](docs/troubleshooting.md)
- [Interview Questions & Scenarios](docs/interview-guide.md)
