# Infrastructure as Code with Terraform

A complete, modular, multi-tier **AWS infrastructure** provisioned with **Terraform >= 1.10**, featuring a custom multi-AZ VPC, public/private subnets, Internet Gateway, optional NAT Gateway, Application Load Balancer, Auto Scaling EC2 compute with IMDSv2 and SSM Session Manager, least-privilege IAM & Security Groups, S3 asset bucket, **S3 remote state with native S3 lockfiles (`use_lockfile = true`)**, CloudWatch monitoring/logs/alarms, security scanning configs, and a working Python web application with automated tests and Docker support.

### What Is Infrastructure as Code (IaC) with Terraform?
**Infrastructure as Code (IaC)** means building and managing cloud resources (servers, networks, load balancers, storage, security rules) by writing **code files** instead of manually clicking buttons in the AWS Console. **Terraform** reads those files, previews every change (`terraform plan`), creates resources automatically in the right order (`terraform apply`), and tears everything down cleanly (`terraform destroy`) — giving you **consistent**, **version-controlled**, and **cost-friendly** environments.

### What This Project Is About (In Short)
- **Networking & Security:** Multi-AZ VPC, public/private subnets, Internet Gateway, optional NAT Gateway, **free S3 VPC Gateway Endpoint**, and strict Security Groups (**no SSH port `22`** — only `ALB → EC2 :8080`).
- **Compute & Load Balancing:** Hardened public **Application Load Balancer** (optional access logs, HTTPS redirect & WAFv2) forwarding to an **Auto Scaling Group** of EC2 instances with **IMDSv2** and **SSM Session Manager**.
- **Storage & Encryption:** Private, versioned, encrypted **S3 buckets** plus an optional rotating **KMS Customer-Managed Key** (`enable_kms_cmk`).
- **State, Monitoring & CI/CD:** Encrypted **S3 remote state with native lockfiles (`use_lockfile = true`)**, CloudWatch logs/alarms/dashboard + SNS alerts, and **GitHub Actions** running `fmt`, `validate`, `TFLint`, `Gitleaks`, `Checkov`, and `Trivy` on every PR.
- **App & FinOps Design:** Includes the unified **`cloude-ops` Multi-Cloud Command Center** (`app/backend/` FastAPI + WebSockets + `boto3`, `app/frontend/` React 18 + Vite + Tailwind + Recharts) running on port `8080` behind the ALB, plus feature flags that keep `dev` low-cost while enabling full high availability in `prod`.

> **In one sentence:** *A modular, production-ready AWS multi-tier infrastructure built with Terraform `>= 1.10`, native S3 state locking, zero-SSH SSM access, automated DevSecOps CI/CD gates, and cost-controlled `dev`/`prod` environments.*

---

## 1. Project Introduction & Business Use Case

### The Business Problem
Provisioning cloud infrastructure manually in the AWS Console (**"ClickOps"**) introduces serious operational, security, and financial risks:
- **Configuration drift & unreproducible environments:** `dev` and `prod` gradually diverge, causing "works in dev, breaks in prod" outages.
- **Over-permissive network & identity exposure:** Exposed SSH port `22`, public compute subnets, long-lived IAM access keys, and SSRF-vulnerable IMDSv1 metadata endpoints.
- **Unencrypted storage & weak observability:** Unencrypted disks/buckets/logs and missing alarms that delay incident detection.
- **State corruption during collaboration:** Local or unlocked state files risk concurrent edits overwriting live infrastructure.
- **Unexpected cloud bills:** Always-on NAT Gateways, WAFs, or forgotten lab resources silently accumulate hourly charges.

### The Engineering Solution
This repository replaces manual setup with **version-controlled, modular Terraform (`>= 1.10`)** and automated **shift-left DevSecOps gates**:
- **Reusable multi-tier modules:** 8 cohesive modules (`vpc`, `security-groups`, `iam`, `kms`, `s3-assets`, `alb`, `compute`, `monitoring`) orchestrated from `main.tf`.
- **Safe remote state & native locking:** Encrypted, versioned S3 backend (`bootstrap/main.tf`) using Terraform 1.10+ native conditional-write lockfiles (`use_lockfile = true`) — no DynamoDB table required.
- **Zero-SSH, Zero-Trust compute:** Multi-AZ VPC isolation with **SG chaining (`ALB -> EC2 :8080` only)**, **IMDSv2 enforced**, **SSM Session Manager** shell access, and a **free S3 VPC Gateway Endpoint** (`enable_s3_endpoint = true`).
- **Hardened ingress & encryption at rest:** ALB drops invalid header fields (`drop_invalid_header_fields = true`), supports optional **ALB Access Logs** and **AWS WAFv2**, and optional rotating **KMS CMK** encryption for S3 assets, CloudWatch Log Groups, and SNS alerts.
- **Shift-left CI/CD compliance:** GitHub Actions (`.github/workflows/terraform-ci.yml`) runs Python unit tests, `terraform fmt`, `terraform validate`, `TFLint`, `Gitleaks`, `Checkov`, and `Trivy` on every pull request, plus a template for passwordless **OIDC `terraform plan` & daily drift detection** (`.github/workflows/terraform-plan-oidc.yml.example`).

### Dual-Mode FinOps Strategy (`dev` vs. `prod`)
| Feature Flag | `envs/dev` (Low-Cost Lab) | `envs/prod` (Hardened HA) | Why It Matters |
| --- | --- | --- | --- |
| `enable_nat_gateway` | `false` | `true` | Avoids NAT Gateway hourly charges during learning; enforces private EC2 subnets in `prod` |
| `enable_s3_endpoint` | `true` | `true` | **Free** S3 Gateway Endpoint eliminates NAT data-processing fees for S3 traffic |
| `enable_alb_access_logs` | `false` | `true` | Captures forensic HTTP request logs in encrypted S3 for `prod` auditing |
| `enable_waf` | `false` | `false` *(set `true` as needed)* | Optional AWS WAFv2 Managed Rules; disabled by default to avoid hourly WAF fees |
| `enable_kms_cmk` | `false` | `true` | Saves ~\$1/mo in `dev`; enables rotating CMK encryption in `prod` |
| `instance_type` / ASG | `t3.micro` (`1–2`) | `t3.small` (`2–6`) | Right-sized lab footprint vs. multi-AZ auto-scaling capacity |

### Business Value & Module Mapping Table
| Enterprise Requirement | Implementation in This Repository | Exact File(s) / Module(s) |
| --- | --- | --- |
| **Zero-Trust Network & Access** | No SSH port `22`, SG-to-SG chaining (`:8080`), IMDSv2, SSM Session Manager, private subnets in `prod` | `modules/security-groups/`, `modules/iam/`, `modules/compute/` |
| **High Availability & Resilience** | Multi-AZ VPC (2 AZs), ALB health checks (`/health`), ASG rolling refreshes & CPU target tracking | `modules/vpc/`, `modules/alb/`, `modules/compute/` |
| **State Integrity & Collaboration** | Encrypted, versioned S3 remote state with `use_lockfile = true` & `prevent_destroy = true` | `backend.tf`, `bootstrap/main.tf`, `envs/*/backend.hcl.example` |
| **Encryption & Edge Hardening** | Optional rotating KMS CMK, `drop_invalid_header_fields = true`, optional ALB Access Logs & WAFv2, TLS-only S3 | `modules/kms/`, `modules/alb/`, `modules/s3-assets/` |
| **FinOps Cost Control** | Feature flags for NAT/WAF/KMS/logs, free S3 Gateway Endpoint, OmniCloud FinOps dashboard (`app/`) | `variables.tf`, `locals.tf`, `envs/*/*.example`, `app/` |
| **Observability & Incident Response** | App logs, VPC Flow Logs, 3 CloudWatch alarms, overview dashboard, SNS email alerts | `main.tf`, `modules/vpc/`, `modules/monitoring/` |
| **Automated DevSecOps Compliance** | `fmt`, `validate`, `TFLint`, `Gitleaks`, `Checkov`, `Trivy` on PRs + OIDC drift-detection template | `.github/workflows/terraform-ci.yml`, `.github/workflows/terraform-plan-oidc.yml.example`, `scripts/security-scan.sh` |

---

## 2. Architecture Diagram

![AWS Infrastructure Architecture](docs/architecture-diagram.png)

### Traffic & Control Flow
- **Outside VPC — Internet Users:** Send `HTTP :80` (or `HTTPS :443` when `certificate_arn` is configured) traffic into the VPC through the **Internet Gateway**.
- **Outside VPC — Terraform CLI (`>= 1.10`):** Provisions and manages all AWS resources, storing encrypted remote state in the **S3 State Bucket** using native conditional-write lockfiles (`use_lockfile = true`).
- **Outside VPC — CloudWatch:** Collects **VPC Flow Logs**, EC2 application logs (`/aws/ec2/<prefix>-webapp`), and hosts 3 metric alarms (`alb-5xx-high`, `unhealthy-targets`, `asg-high-cpu`) plus an overview dashboard.
- **VPC (`10.10.0.0/16`, 2 Availability Zones: `ap-south-1a`, `ap-south-1b`):**
  - **Public Subnets (`10.10.1.0/24`, `10.10.2.0/24`):** Host the **Application Load Balancer (ALB)** across both AZs and the optional **NAT Gateway** (`prod: true` | `dev: false`).
  - **Private Subnets (`10.10.10.0/24`, `10.10.20.0/24`):** Host the **Auto Scaling Group (ASG)** running Amazon Linux 2023 EC2 instances with the Python web app on port `8080`, **IMDSv2 enforced**, encrypted 20 GB `gp3` EBS volumes, and **SSM Session Manager** access.
- **Storage & Security:**
  - **Security Group Chaining:** `ALB SG -> App SG :8080 ONLY` (zero SSH port `22` ingress anywhere).
  - **Private S3 Assets Bucket:** Encrypted (AES256), versioned, public access blocked, TLS-only bucket policy; accessed by EC2 via a least-privilege IAM instance profile over HTTPS.

> **Cost-Saving Dev Mode:** When `enable_nat_gateway = false` (default in `dev`), instances run in public subnets with **no public SSH port** (only port `8080` from the ALB SG) so you avoid the ~$32/month NAT Gateway charge while learning. Set `enable_nat_gateway = true` in `prod` to place EC2 inside private subnets behind NAT.

### Repository Structure (AWS)

```text
terraform-aws-infrastructure/
├── versions.tf                 # Terraform >= 1.10.0 & hashicorp/aws (~> 5.80)
├── backend.tf                  # S3 remote state + native lockfile (use_lockfile = true)
├── providers.tf                # AWS provider region & default_tags
├── locals.tf                   # Computed names, subnet selection & common_tags
├── variables.tf                # Input declarations & validation rules
├── main.tf                     # Root orchestrator calling all 7 modules
├── outputs.tf                  # app_url, alb_dns_name, asg_name, vpc_id, etc.
├── bootstrap/
│   └── main.tf                 # Encrypted, versioned S3 state bucket (prevent_destroy = true)
├── modules/
│   ├── vpc/                    # VPC, subnets, IGW, optional NAT, free S3 endpoint, Flow Logs
│   ├── security-groups/        # ALB SG & App SG (port 8080 only; no SSH port 22)
│   ├── iam/                    # EC2 IAM Role (SSM + scoped S3 + CW Logs + Cost Explorer)
│   ├── kms/                    # Optional rotating KMS CMK for S3, CW Logs & SNS
│   ├── s3-assets/              # Private encrypted versioned S3 assets bucket (TLS only)
│   ├── alb/                    # Hardened ALB, optional access logs & WAFv2, HTTP/HTTPS
│   ├── compute/                # Launch Template (IMDSv2, gp3), ASG, user_data, CPU scaling
│   └── monitoring/             # CloudWatch Dashboard, 3 Alarms, optional KMS-encrypted SNS
├── envs/
│   ├── dev/                    # backend.hcl.example & terraform.tfvars.example (no NAT)
│   └── prod/                   # backend.hcl.example & terraform.tfvars.example (NAT + HA)
├── app/
│   ├── backend/                # cloude-ops FastAPI + WebSockets + boto3 + test_main.py
│   ├── frontend/               # React 18 + TypeScript + Vite + Tailwind + Recharts UI
│   └── start.sh                # Local dual-service launcher (backend + frontend)
├── scripts/                    # bootstrap-state, validate, provision, destroy, security-scan
├── .github/workflows/          # terraform-ci.yml & terraform-plan-oidc.yml.example
├── .tflint.hcl, .checkov.yaml  # IaC linting & security policy configs
├── docker-compose.yml          # Local container test setup
└── docs/                       # architecture-diagram.png, terraform-code-flow.png & guides
```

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
- AWS CLI v2 (or Azure CLI `az` / Google Cloud SDK `gcloud` if deploying to Azure / GCP)
- Optional security linters: `tflint`, `trivy`, `checkov`, `gitleaks`

---

## 5. Step-by-Step Deployment & Local Run Guide

Click any stage below to expand its exact commands, flags, and verification notes. All commands match `scripts/` and `envs/`.

<details open>
<summary><b>🚀 Stage 1: Local Testing (Zero AWS Account Needed)</b></summary>

```bash
git clone https://github.com/venkataguruswamich/terraform-aws-infrastructure.git
cd terraform-aws-infrastructure
chmod +x scripts/*.sh

# 1. Run Python unit tests, terraform fmt/validate (root & bootstrap), and optional tflint
./scripts/validate.sh

# 2. Optional: run local security scans (gitleaks, trivy, checkov if installed)
./scripts/security-scan.sh

# 3. Optional: run the unified cloude-ops stack locally via Docker Compose (port 8080)
cp .env.example .env
docker compose up --build -d
curl -s http://localhost:8080/health
curl -s http://localhost:8080/info
docker compose down
```

**Expected output:** All `app/backend/` unit & contract tests print `OK`, `terraform validate` prints `Success! The configuration is valid.`, and `/health` returns `{"status": "UP", "service": "cloude-ops", ...}`.

</details>

<details>
<summary><b>🔐 Stage 2: AWS Prerequisites & Authentication</b></summary>

Authenticate with short-lived credentials (AWS SSO, IAM role, or temporary env vars — **never commit keys**). See [Section 6](#6-how-to-generate-credentials--keys-aws-azure--gcp) for full key generation steps across AWS, Azure, and GCP.

```bash
aws sso login   # or configure your IAM role / AWS CLI profile
aws sts get-caller-identity
```

</details>

<details>
<summary><b>🪣 Stage 3: Remote State Bootstrap (One-Time Setup)</b></summary>

Creates the versioned, AES256-encrypted, TLS-only S3 bucket (`prevent_destroy = true`) for Terraform remote state and native lockfiles (`use_lockfile = true`):

```bash
# Usage: ./scripts/bootstrap-state.sh <globally-unique-tfstate-bucket-name> [aws-region]
./scripts/bootstrap-state.sh my-unique-tfstate-bucket-2026 ap-south-1
```

</details>

<details>
<summary><b>⚙️ Stage 4: Dev Environment Configuration & Provisioning</b></summary>

```bash
cp envs/dev/backend.hcl.example envs/dev/backend.hcl
cp envs/dev/terraform.tfvars.example envs/dev/terraform.tfvars

# Edit envs/dev/backend.hcl and replace:
#   bucket = "replace-with-unique-tfstate-bucket-name"
# with your actual state bucket name.

# Runs: init -reconfigure -> fmt -check -> validate -> plan -out=tfplan-dev -> prompt (yes/no) -> apply
./scripts/provision.sh dev
```

</details>

<details>
<summary><b>✅ Stage 5: Verification & Cleanup (Dev)</b></summary>

```bash
# 1. Test live ALB endpoints
ALB_URL=$(terraform output -raw app_url)
curl -i "${ALB_URL}/health"
curl -i "${ALB_URL}/info"

# 2. Optional: connect to an ASG instance via AWS SSM Session Manager (no SSH key needed)
ASG_NAME=$(terraform output -raw asg_name)
INSTANCE_ID=$(aws autoscaling describe-auto-scaling-groups \
  --auto-scaling-group-names "${ASG_NAME}" \
  --region ap-south-1 \
  --query 'AutoScalingGroups[0].Instances[0].InstanceId' \
  --output text)
aws ssm start-session --target "${INSTANCE_ID}" --region ap-south-1

# 3. Destroy all dev resources to stop billing (type 'dev' when prompted)
#    Note: bootstrap/ S3 state bucket stays protected (prevent_destroy = true).
./scripts/destroy.sh dev
```

</details>

---

## 5A. Production Deployment Guide (`envs/prod/` — Verified AWS Architecture)

The production environment deploys a resilient, multi-AZ architecture using the verified configuration in `envs/prod/terraform.tfvars.example`, `envs/prod/backend.hcl.example`, `main.tf`, `bootstrap/main.tf`, and `modules/*`.

### Verified Production Configuration (`prod`)

| Setting / Component | Verified Value / Configuration | Source |
| --- | --- | --- |
| **Cloud Provider & Region** | AWS — `ap-south-1` (Mumbai) | `envs/prod/terraform.tfvars.example` |
| **Environment** | `prod` | `envs/prod/terraform.tfvars.example` |
| **VPC CIDR** | `10.20.0.0/16` (DNS support & hostnames enabled) | `envs/prod/terraform.tfvars.example`, `modules/vpc/` |
| **Availability Zones** | `ap-south-1a`, `ap-south-1b` | `envs/prod/terraform.tfvars.example` |
| **Public Subnets (2)** | `10.20.1.0/24`, `10.20.2.0/24` (`map_public_ip_on_launch = false`) | `envs/prod/terraform.tfvars.example`, `modules/vpc/` |
| **Private Subnets (2)** | `10.20.10.0/24`, `10.20.20.0/24` | `envs/prod/terraform.tfvars.example`, `modules/vpc/` |
| **Internet Gateway & NAT** | 1 Internet Gateway + 1 NAT Gateway & Elastic IP (`enable_nat_gateway = true`) | `modules/vpc/` |
| **Load Balancer** | Public Application Load Balancer (HTTP `:80`; HTTPS `:443` when `certificate_arn` is set) | `modules/alb/` |
| **Compute (ASG)** | EC2 Auto Scaling Group — Amazon Linux 2023, `t3.small`, `min = 2`, `desired = 2`, `max = 6`, IMDSv2 enforced, 20 GB encrypted `gp3` EBS | `envs/prod/terraform.tfvars.example`, `modules/compute/` |
| **Application & Health** | Python web app on port `8080`, ALB health check on `/health` (HTTP `200`) | `modules/alb/`, `modules/compute/user_data.sh.tftpl` |
| **S3 Assets Bucket** | Private, AES256-encrypted, versioned, public access blocked, TLS-only policy (`force_destroy_buckets = false`) | `envs/prod/terraform.tfvars.example`, `modules/s3-assets/` |
| **Terraform Remote State** | S3 bucket (versioned, AES256-encrypted, TLS-only, `prevent_destroy = true`) + native S3 locking (`use_lockfile = true`) | `backend.tf`, `bootstrap/main.tf`, `envs/prod/backend.hcl.example` |
| **IAM & Security** | Least-privilege EC2 IAM role (SSM + scoped S3 read + CW Logs write), Flow Logs IAM role, SG chaining (`ALB -> App :8080` only, no SSH port `22`) | `modules/iam/`, `modules/security-groups/`, `modules/vpc/` |
| **Observability & Alerts** | App logs (`/aws/ec2/<prefix>-webapp`), VPC Flow Logs (`/aws/vpc/<prefix>-flow-logs`), 30-day retention, 3 CloudWatch alarms, dashboard, SNS email topic | `main.tf`, `modules/vpc/`, `modules/monitoring/` |

> **Why Public ALB + Private EC2 Subnets?** Placing the **ALB in public subnets** allows it to accept HTTP/HTTPS requests from internet users via the Internet Gateway. Placing **EC2 instances in private subnets** (`enable_nat_gateway = true`) removes direct public IPs and internet ingress, shrinking the attack surface to only ALB-forwarded traffic on port `8080`. Outbound traffic (OS updates, SSM Session Manager, CloudWatch agent, S3) routes safely through the NAT Gateway.

### Exact Production Deployment Order (Click Any Step to Expand)

<details open>
<summary><b>🚀 Step 1: Clone Repository & Prepare Scripts</b></summary>

```bash
git clone https://github.com/venkataguruswamich/terraform-aws-infrastructure.git
cd terraform-aws-infrastructure
chmod +x scripts/*.sh
```

</details>

<details>
<summary><b>🛠️ Step 2: Install & Verify Terraform and AWS CLI</b></summary>

```bash
terraform version   # Requires >= 1.10.0
aws --version       # AWS CLI v2
```

</details>

<details>
<summary><b>🔐 Step 3: Authenticate Using an AWS Profile</b></summary>

Never hardcode AWS keys inside Terraform files or commit credentials:

```bash
export AWS_PROFILE="<YOUR_AWS_PROFILE>"
aws sso login --profile "${AWS_PROFILE}"   # omit if using an IAM profile/keys
```

</details>

<details>
<summary><b>🪪 Step 4: Verify AWS Identity</b></summary>

```bash
aws sts get-caller-identity --profile "${AWS_PROFILE}"
export AWS_PROFILE="terraform-proc"
aws sts get-caller-identity
```

Confirm the returned account and role match your target production account before continuing.

</details>

<details>
<summary><b>🛡️ Step 5: Run Local Validation & Security Scans</b></summary>

```bash
./scripts/validate.sh
./scripts/security-scan.sh
```

</details>

<details>
<summary><b>🪣 Step 6: Bootstrap the S3 Remote State Bucket (One-Time)</b></summary>

```bash
./scripts/bootstrap-state.sh <YOUR_UNIQUE_TFSTATE_BUCKET> ap-south-1
```

Creates the versioned, AES256-encrypted, TLS-only state bucket with `prevent_destroy = true`.

</details>

<details>
<summary><b>📝 Step 7: Configure <code>envs/prod/backend.hcl</code></b></summary>

```bash
cp envs/prod/backend.hcl.example envs/prod/backend.hcl
# Update: bucket = "<YOUR_UNIQUE_TFSTATE_BUCKET>"
# Keep:   key = "prod/terraform.tfstate", region = "ap-south-1", encrypt = true, use_lockfile = true
```

</details>

<details>
<summary><b>🔌 Step 8: Initialize Terraform with the Production Backend</b></summary>

```bash
terraform init -reconfigure -backend-config=envs/prod/backend.hcl
```

</details>

<details>
<summary><b>📄 Step 9: Create <code>envs/prod/terraform.tfvars</code> from Example</b></summary>

```bash
cp envs/prod/terraform.tfvars.example envs/prod/terraform.tfvars
```

</details>

<details>
<summary><b>⚙️ Step 10: Configure Production Variables</b></summary>

Edit `envs/prod/terraform.tfvars`:
- 1. Clear the stale local state in bootstrap/ so Terraform starts fresh
  ```bash
  rm -f bootstrap/terraform.tfstate bootstrap/terraform.tfstate.backup
  ```
- 2. Ensure your AWS profile is active
  ,,,bash
  export AWS_PROFILE="terraform-proc"
  ,,,
- 3. Create your new S3 remote state bucket
  ,,,bash
  ./scripts/bootstrap-state.sh cloude-ops-terraform-aws-infrastructure-742016294380-ap-south-1 ap-south-1
  ,,,
- 4. Ensure envs/prod/backend.hcl uses the new lowercase bucket name
,,,bash
   cat << 'EOF' > envs/prod/backend.hcl
   bucket       = "cloude-ops-terraform-aws-infrastructure-742016294380-ap-south-1"
   key          = "prod/terraform.tfstate"
   region       = "ap-south-1"
   encrypt      = true
   use_lockfile = true
   EOF
 ,,,

- 5. Ensure project_name is lowercase in envs/prod/terraform.tfvars
  ,,,
    sed -i 's/project_name *= *"Cloude_ops"/project_name = "cloude-ops"/' envs/prod/terraform.tfvars
  ,,,
- 6. Provision your prod infrastructure
  ,,,bash
    ./scripts/provision.sh prod
  ,,,

</details>

<details>
<summary><b>🔍 Step 11: Run Formatting & Validation Checks</b></summary>

```bash
terraform fmt -check -recursive
terraform validate
```

</details>

<details>
<summary><b>📋 Step 12: Generate & Inspect the Production Terraform Plan</b></summary>

```bash
terraform plan -var-file=envs/prod/terraform.tfvars -out=tfplan-prod
```

Carefully review every resource to be created, modified, or destroyed before applying.

</details>

<details>
<summary><b>🚢 Step 13: Apply Only After Reviewing & Approving the Plan</b></summary>

```bash
terraform apply tfplan-prod
rm -f tfplan-prod
```

*(Alternatively, `./scripts/provision.sh prod` runs Steps 8, 11, 12, prompts `yes/no`, applies, and prints outputs.)*

</details>

<details>
<summary><b>✅ Step 14: Verify Deployed Application, ASG Instances & ALB Target Health</b></summary>

Retrieve the live ALB DNS name and URL from Terraform outputs:
```bash
ALB_DNS_NAME=$(terraform output -raw alb_dns_name)
APP_URL=$(terraform output -raw app_url)
echo "ALB DNS: ${ALB_DNS_NAME}"
echo "App URL: ${APP_URL}"
```

Check both application endpoints:
```bash
curl -i "http://${ALB_DNS_NAME}/health"
curl -i "http://${ALB_DNS_NAME}/info"
```
- **Expected `/health` response:** HTTP `200 OK` with JSON body `{"status": "UP", "service": "cloude-ops", ...}`.
- **Expected `/info` response:** HTTP `200 OK` with JSON containing `service`, `environment` (`"prod"`), `hostname`, and UTC `timestamp`.

Verify Auto Scaling instances and ALB target health using AWS CLI:
```bash
ASG_NAME=$(terraform output -raw asg_name)

# Check ASG instance lifecycle & health state
aws autoscaling describe-auto-scaling-groups \
  --auto-scaling-group-names "${ASG_NAME}" \
  --region ap-south-1 \
  --profile "${AWS_PROFILE}" \
  --query 'AutoScalingGroups[0].Instances[*].[InstanceId,AvailabilityZone,LifecycleState,HealthStatus]' \
  --output table

# Retrieve Target Group ARN and verify targets are 'healthy'
TG_ARN=$(aws elbv2 describe-target-groups \
  --names "tf-multitier-prod-tg" \
  --region ap-south-1 \
  --profile "${AWS_PROFILE}" \
  --query 'TargetGroups[0].TargetGroupArn' \
  --output text)

aws elbv2 describe-target-health \
  --target-group-arn "${TG_ARN}" \
  --region ap-south-1 \
  --profile "${AWS_PROFILE}" \
  --query 'TargetHealthDescriptions[*].[Target.Id,Target.Port,TargetHealth.State]' \
  --output table
```

</details>

<details>
<summary><b>📊 Monitoring & Notification Verification (CloudWatch & SNS)</b></summary>

- **CloudWatch Dashboard:** Retrieve the name with `terraform output -raw cloudwatch_dashboard_name` (default: `tf-multitier-prod-overview`) and open **AWS Console → CloudWatch → Dashboards** in `ap-south-1`. It displays ALB request count & target 5XX errors, healthy vs. unhealthy hosts, and ASG average CPU utilization.
- **Application Logs:** Retrieve the log group with `terraform output -raw app_log_group_name` (`/aws/ec2/tf-multitier-prod-webapp`). Tail recent events via:
  ```bash
  aws logs describe-log-streams \
    --log-group-name "$(terraform output -raw app_log_group_name)" \
    --region ap-south-1 \
    --profile "${AWS_PROFILE}"
  ```
- **VPC Flow Logs:** Stored in `/aws/vpc/tf-multitier-prod-flow-logs` (30-day retention, `traffic_type = "ALL"`). Inspect them in **CloudWatch → Log groups** or via `aws logs tail /aws/vpc/tf-multitier-prod-flow-logs --region ap-south-1 --profile "${AWS_PROFILE}"`.
- **CloudWatch Alarms (3):**
  1. `<prefix>-alb-5xx-high` — Triggers when ALB `HTTPCode_ELB_5XX_Count` is `>= 5` for 2 consecutive 60-second periods.
  2. `<prefix>-unhealthy-targets` — Triggers when `UnHealthyHostCount` is `>= 1` for 2 consecutive 60-second periods.
  3. `<prefix>-asg-high-cpu` — Triggers when ASG average `CPUUtilization` exceeds `80%` for 5 consecutive 60-second periods.
- **SNS Email Notifications:** When `alarm_email` is set, Terraform creates an SNS topic (`<prefix>-alerts`) and an email subscription. **Email delivery will not work until the recipient opens the AWS confirmation email and clicks "Confirm subscription".** Verify status (`Confirmed` vs. `PendingConfirmation`) in **SNS → Topics → Subscriptions**.

</details>

<details>
<summary><b>🔒 HTTP Initial Testing & HTTPS / Custom Domain Configuration</b></summary>

- **Initial Deployment (HTTP-only):** When `certificate_arn = ""`, the ALB listens on port `80` using the AWS-generated DNS name (`<prefix>-alb-*.ap-south-1.elb.amazonaws.com`). **HTTP-only deployment is intended strictly for initial testing and must not be treated as a secure production website.**
- **Enabling HTTPS Later (ACM + Custom Domain):**
  1. Register or configure a custom domain name.
  2. Request a public TLS certificate in **AWS Certificate Manager (ACM)** in region **`ap-south-1`** (must match the ALB region).
  3. Complete domain ownership validation (DNS validation recommended).
  4. Point your domain DNS record (e.g., Route 53 Alias or CNAME) to the ALB DNS name (`terraform output -raw alb_dns_name`).
  5. Set `certificate_arn = "arn:aws:acm:ap-south-1:<ACCOUNT_ID>:certificate/<CERT_ID>"` in `envs/prod/terraform.tfvars`.
  6. Run `terraform plan -var-file=envs/prod/terraform.tfvars -out=tfplan-prod` and review changes (adds port `443` HTTPS listener with `ELBSecurityPolicy-TLS13-1-2-2021-06`, opens port `443` on ALB SG, and changes HTTP `:80` to a `301` redirect to HTTPS).
  7. Run `terraform apply tfplan-prod`.
  8. Verify HTTPS and HTTP-to-HTTPS redirection with `curl -I http://<your-domain>/health` (expect `301`) and `curl -i https://<your-domain>/health` (expect `200`).

</details>

<details>
<summary><b>🧹 Complete Production Cleanup (Safe Teardown & State Bucket Retention)</b></summary>

> **Important:**
> - **Root vs. Bootstrap State:** Production infrastructure is managed by the root Terraform configuration. The S3 state bucket created by `bootstrap/main.tf` is **separate** and has `prevent_destroy = true`. Running root `terraform destroy` **does not** delete the bootstrap state bucket.
> - **Retain the State Bucket:** Keep the bootstrap S3 state bucket so future Terraform deployments, plans, and audits continue working.
> - **Do not manually delete AWS resources in the console** — manual deletions cause state drift and break clean teardown. Always inspect `terraform state` and the destroy plan output.

1. **Destroy the production environment:**
   ```bash
   export AWS_PROFILE="<YOUR_AWS_PROFILE>"
   terraform init -reconfigure -backend-config=envs/prod/backend.hcl
   terraform state list
   ./scripts/destroy.sh prod
   # Type 'prod' when prompted after reviewing the destroy plan.
   ```
   *(If `force_destroy_buckets = false` and objects exist inside the S3 assets or ALB logs bucket, empty or archive those objects first before re-running `terraform destroy`.)*
2. **Verify production resources are removed:**
   ```bash
   # Check VPCs, ALBs, ASGs, NAT Gateways, EC2 instances, SGs, and assets bucket
   aws ec2 describe-vpcs --region ap-south-1 --profile "${AWS_PROFILE}" \
     --filters "Name=tag:Environment,Values=prod" "Name=tag:Project,Values=tf-multitier"
   aws elbv2 describe-load-balancers --region ap-south-1 --profile "${AWS_PROFILE}" \
     --query 'LoadBalancers[?starts_with(LoadBalancerName, `tf-multitier-prod`)].LoadBalancerName'
   aws autoscaling describe-auto-scaling-groups --region ap-south-1 --profile "${AWS_PROFILE}" \
     --query 'AutoScalingGroups[?AutoScalingGroupName==`tf-multitier-prod-asg`].AutoScalingGroupName'
   aws ec2 describe-nat-gateways --region ap-south-1 --profile "${AWS_PROFILE}" \
     --filter "Name=tag:Environment,Values=prod" "Name=state,Values=available,pending"
   aws ec2 describe-instances --region ap-south-1 --profile "${AWS_PROFILE}" \
     --filters "Name=tag:Environment,Values=prod" "Name=instance-state-name,Values=pending,running,stopping,stopped"
   aws ec2 describe-security-groups --region ap-south-1 --profile "${AWS_PROFILE}" \
     --filters "Name=tag:Environment,Values=prod" "Name=tag:Project,Values=tf-multitier"
   aws s3api list-buckets --profile "${AWS_PROFILE}" \
     --query 'Buckets[?starts_with(Name, `tf-multitier-prod-assets`)].Name'
   ```
3. **Optional — Deleting the Bootstrap S3 State Bucket (Only After Root Destroy):**
   - **Never delete the remote state bucket while any environment is still deployed or using it.**
   - Only after confirming all environments are destroyed and backing up any needed state history:
     1. Temporarily change `prevent_destroy = true` to `false` in `bootstrap/main.tf` (locally, without committing if you want to keep protection).
     2. Empty all object versions and delete markers from `<YOUR_UNIQUE_TFSTATE_BUCKET>`.
     3. Run `terraform destroy -var="state_bucket_name=<YOUR_UNIQUE_TFSTATE_BUCKET>" -var="aws_region=ap-south-1"` inside `bootstrap/`.

</details>

---

## 6. How to Generate Credentials & Keys (AWS, Azure & GCP)

> **Security Rule:** **Never hardcode or commit keys/secrets into Git.** The repo's `.gitignore` already blocks `.env`, `*.tfvars`, `backend.hcl`, `credentials.json`, `*.pem`, and `*.key`. Prefer short-lived **SSO / IAM Role / OIDC** authentication whenever possible.

### 6.1 AWS (Used by This Repository)
- **Preferred (SSO / Temporary Credentials):**
  ```bash
  aws configure sso
  aws sso login
  aws sts get-caller-identity
  ```
- **Alternative (IAM User Access Key — for personal lab accounts):**
  1. AWS Console → **IAM** → **Users** → select user → **Security credentials** → **Create access key** → choose *Command Line Interface (CLI)*.
  2. Configure locally (saved outside the repo at `~/.aws/credentials`):
     ```bash
     aws configure
     # Enter AWS Access Key ID, Secret Access Key, region (ap-south-1), output (json)
     ```
  3. Or export temporarily in your terminal session:
     ```bash
     export AWS_ACCESS_KEY_ID="YOUR_ACCESS_KEY_ID"
     export AWS_SECRET_ACCESS_KEY="YOUR_SECRET_ACCESS_KEY"
     export AWS_DEFAULT_REGION="ap-south-1"
     ```
- **SSH Key Pair?** **Not required.** This architecture disables SSH port `22` and uses **AWS SSM Session Manager** via the EC2 IAM Instance Profile.

### 6.2 Azure (If Porting to Azure)
- **Preferred (Interactive CLI Login):**
  ```bash
  az login
  az account show
  ```
- **Alternative (Service Principal Key for Terraform Automation):**
  1. Generate a Service Principal scoped to your subscription:
     ```bash
     az ad sp create-for-rbac \
       --name "terraform-multitier-sp" \
       --role="Contributor" \
       --scopes="/subscriptions/<SUBSCRIPTION_ID>"
     ```
  2. Export the returned values as environment variables (do **not** put them in `.tf` files):
     ```bash
     export ARM_CLIENT_ID="<appId>"
     export ARM_CLIENT_SECRET="<password>"
     export ARM_TENANT_ID="<tenant>"
     export ARM_SUBSCRIPTION_ID="<SUBSCRIPTION_ID>"
     ```
  3. **VM Access Key:** Use **Azure Bastion / Run Command** or generate an SSH key with `ssh-keygen -t ed25519` (never commit the private key).

### 6.3 GCP (If Porting to GCP)
- **Preferred (Application Default Credentials — No Key File Needed):**
  ```bash
  gcloud auth application-default login
  gcloud config set project <PROJECT_ID>
  ```
- **Alternative (Service Account JSON Key):**
  1. Create a service account, grant roles, and download the JSON key file (kept outside the repo or saved as gitignored `credentials.json`):
     ```bash
     gcloud iam service-accounts create terraform-deployer --display-name="Terraform Deployer"
     gcloud projects add-iam-policy-binding <PROJECT_ID> \
       --member="serviceAccount:terraform-deployer@<PROJECT_ID>.iam.gserviceaccount.com" \
       --role="roles/editor"
     gcloud iam service-accounts keys create ~/.config/gcp/terraform-key.json \
       --iam-account="terraform-deployer@<PROJECT_ID>.iam.gserviceaccount.com"
     ```
  2. Point Terraform to the key file via environment variable:
     ```bash
     export GOOGLE_APPLICATION_CREDENTIALS="$HOME/.config/gcp/terraform-key.json"
     ```
  3. **VM Access Key:** Use **Identity-Aware Proxy (IAP)** (`gcloud compute ssh --tunnel-through-iap`) instead of exposing SSH port `22`.

---

## 7. Free Tier Compatibility & Cost Breakdown (AWS, Azure & GCP)

> **Important Cost Notice:** **The complete AWS production architecture (`envs/prod/`) is NOT free.** Even on accounts eligible for AWS Free Tier, multiple resources in this project incur hourly, storage, request, or data-transfer charges. Deploy cloud resources only when required and run `terraform destroy` immediately after lab testing.

### 7.1 AWS (`ap-south-1` — Exact Resource Inventory from `envs/dev/` & `envs/prod/`)

| Module / Resource | `envs/dev` (lab defaults) | `envs/prod` (HA defaults) | Billing / Free Tier Notes |
| --- | --- | --- | --- |
| **EC2 Compute** (`modules/compute/`) | `1 × t3.micro` (`min=1, desired=1, max=2`) | `2 × t3.small` (`min=2, desired=2, max=6`) | `t3.small` is **billed**; `t3.micro`/`t2.micro` may qualify for Free Tier allowances depending on account eligibility and region |
| **EBS Root Volume** (`modules/compute/`) | `1 × 20 GB gp3` encrypted | `2 × 20 GB gp3` encrypted | **Billed** beyond applicable Free Tier EBS allowance |
| **Application Load Balancer** (`modules/alb/`) | `1 × ALB` (HTTP `:80`, optional HTTPS `:443`) | `1 × ALB` (optional ACM TLS redirect) | **Billed** (hourly + LCU usage; not covered as unlimited Free Tier) |
| **NAT Gateway + EIP** (`modules/vpc/`) | **Disabled** (`enable_nat_gateway = false`) | `1 × NAT Gateway + 1 × EIP` (`true`) | **Billed** (hourly + per-GB data processing) |
| **VPC, Subnets, IGW, Route Tables, SGs** | `1 VPC`, `2 public` + `2 private` subnets, `1 IGW`, `2 SGs` | Same topology (`10.20.0.0/16`) | No hourly fee for base VPC/subnet/IGW/SG objects; **data transfer charges may still apply** |
| **S3 Buckets** (`modules/s3-assets/`, `bootstrap/`) | `1` assets bucket + `1` state bucket | `1` assets bucket + `1` state bucket | **Billed** for storage and requests beyond applicable Free Tier allowances |
| **IAM Roles & SSM Session Manager** (`modules/iam/`) | `1` EC2 role + `1` Flow Logs role | Same | No charge for IAM roles or standard SSM Session Manager |
| **CloudWatch & SNS** (`main.tf`, `vpc/`, `monitoring/`) | `2` log groups (7-day), `3` alarms, `1` dashboard, `0` SNS | `2` log groups (30-day), `3` alarms, `1` dashboard, `1` SNS | **Billed** for log ingestion/storage, custom metrics, alarms, and SNS notifications beyond applicable allowances |

- **Chargeable Production Resources to Watch:** Application Load Balancer, NAT Gateway + data processing, `t3.small` EC2 instances, EBS storage, CloudWatch logs/metrics/alarms beyond allowances, data transfer, and S3 storage/requests.
- **Cost Control Recommendation:** Deploy only when needed, verify your exact regional pricing in the AWS Pricing Calculator before running `terraform apply`, keep `enable_nat_gateway = false` in `dev` for learning, and destroy chargeable resources immediately after lab testing with `./scripts/destroy.sh <env>`.

### 7.2 Azure (Equivalent Architecture Cost & Free Tier)

| Component | `dev` Equivalent | Free Tier / Billing Notes |
| --- | --- | --- |
| **VM / VMSS** | `1 × B1s` (Linux) | May qualify for limited Free Tier hours; larger SKUs are billed |
| **OS Disk** | `1 × 30 GB Standard SSD` | Billed beyond applicable Free Tier disk allowances |
| **Azure Application Gateway (L7)** | `1 × Basic/Standard_v2` | **Billed** (hourly + capacity units; not Free Tier) |
| **NAT Gateway** | Disabled in `dev` | **Billed** when enabled (hourly + data processing) |
| **VNet, Subnets, NSG, Managed Identity** | `1 VNet`, `2+2` subnets | No base hourly fee; data transfer may apply |
| **Blob Storage** (assets + TF state) | `2` private containers | Billed for storage and requests beyond applicable allowances |
| **Azure Monitor / Log Analytics** | Basic logs & alerts | Billed beyond applicable ingestion/retention allowances |

- **Cost Control Recommendation:** Check current Azure regional pricing, keep NAT disabled in `dev`, and run `terraform destroy` immediately after testing.

### 7.3 GCP (Equivalent Architecture Cost & Free Tier)

| Component | `dev` Equivalent | Free Tier / Billing Notes |
| --- | --- | --- |
| **Compute Engine / MIG** | `1 × e2-micro` (eligible US regions) | May qualify for limited Always Free allowance in eligible regions; other regions/SKUs are billed |
| **Boot Disk** | `1 × 20 GB Standard PD` | Billed beyond applicable Free Tier allowances |
| **External Application Load Balancer** | `1 × Global Forwarding Rule` | **Billed** (forwarding rule + data processing; not Free Tier) |
| **Cloud NAT** | Disabled in `dev` | **Billed** when enabled (hourly + data processing) |
| **VPC, Subnets, Firewall Rules, IAM, IAP** | `1 VPC`, `2+2` subnets | No base hourly fee; egress/data transfer may apply |
| **Cloud Storage (GCS)** (assets + TF state) | `2` private buckets | Billed for storage and operations beyond applicable allowances |
| **Cloud Monitoring & Logging** | Basic logs & alerts | Billed beyond applicable monthly ingestion allowances |

- **Cost Control Recommendation:** Check current GCP regional pricing, disable Cloud NAT in `dev`, and run `terraform destroy` immediately after testing.

---

## 8. Multi-Cloud Portability Guide — Where to Modify for Azure / GCP

Terraform's **HCL syntax, variables, outputs, and modular structure** work across AWS, Azure, and GCP. However, **AWS provider resources (`aws_*`) will not run unchanged on Azure or GCP**. Below are the exact files and modules you must modify to deploy on another cloud platform:

| File / Directory | What Must Change | Azure Equivalent | GCP Equivalent |
| --- | --- | --- | --- |
| `versions.tf` & `providers.tf` | Swap `hashicorp/aws` provider block | `hashicorp/azurerm` (`features {}`) | `hashicorp/google` (`project`, `region`) |
| `backend.tf` & `bootstrap/` | Replace S3 remote state + `use_lockfile = true` | `backend "azurerm"` (Azure Blob Storage container; native lease locking) | `backend "gcs"` (Google Cloud Storage bucket; native locking) |
| `modules/vpc/` | Replace VPC, subnets, IGW, NAT, Flow Logs | Virtual Network (VNet), Subnets, NAT Gateway, NSG Flow Logs | VPC Network, Subnets, Cloud Router + Cloud NAT, VPC Flow Logs |
| `modules/security-groups/` | Replace SG-to-SG rules (no SSH port `22`) | Network Security Groups (NSGs) / Application Security Groups (ASGs) | VPC Firewall Rules (service account or network tag targeting) |
| `modules/iam/` | Replace IAM role, instance profile, SSM | Managed Identity + RBAC + Azure Bastion / Run Command | Service Account + IAM Bindings + Identity-Aware Proxy (IAP) |
| `modules/s3-assets/` | Replace private encrypted versioned bucket | Azure Storage Account + private Blob Container | Cloud Storage (GCS) Bucket with uniform bucket-level access |
| `modules/alb/` | Replace ALB, Target Group, listeners | Azure Application Gateway (L7) + Backend Pool | Global External Application Load Balancer + Backend Service |
| `modules/compute/` | Replace Launch Template, ASG, `user_data` | Virtual Machine Scale Set (VMSS) + `custom_data` | Managed Instance Group (MIG) + Instance Template + startup script |
| `modules/monitoring/` | Replace CloudWatch logs, alarms, dashboard, SNS | Azure Monitor + Log Analytics + Action Groups | Cloud Monitoring + Cloud Logging + Alerting Policies |
| `envs/*/backend.hcl.example` & `terraform.tfvars.example` | Update backend config keys, regions, VM SKUs | Subscription/resource group, `Standard_B1s`, Blob backend keys | Project ID, `e2-micro`, GCS backend keys |
| `app/` (`server.py`, `Dockerfile`, `docker-compose.yml`) | **No code changes required** (100% cloud-agnostic!) | Same container/app; only update `APP_ENV`/`APP_MESSAGE` (or future SDK calls for Blob Storage) | Same container/app; only update `APP_ENV`/`APP_MESSAGE` (or future SDK calls for GCS) |

---

## 9. Understanding Terraform Code & Execution Flow

![Terraform Code and Execution Flow](docs/terraform-code-flow.png)

Use this ordered walkthrough to read and understand the Terraform codebase from start to finish:

### Phase A: Configuration & Code Reading Order
1. **Core Setup (`versions.tf`, `providers.tf`, `backend.tf`):**
   - `versions.tf` pins Terraform `>= 1.10.0` and the `hashicorp/aws` provider (`~> 5.80`).
   - `providers.tf` configures the AWS region and `default_tags` applied automatically to supported resources.
   - `backend.tf` enables encrypted S3 remote state with native lockfiles (`use_lockfile = true`).
2. **Inputs & Computed Values (`variables.tf`, `locals.tf`, `envs/<env>/terraform.tfvars`):**
   - `variables.tf` declares all configurable inputs (`vpc_cidr`, `instance_type`, `enable_nat_gateway`, etc.) and validation rules.
   - `envs/dev/terraform.tfvars` (or `prod`) supplies the actual environment values.
   - `locals.tf` computes reusable values (`name_prefix`, `compute_subnet_ids`, `assets_bucket_name`, `common_tags`).
3. **Root Orchestrator (`main.tf`):**
   - Creates the app CloudWatch Log Group and calls all 7 reusable modules under `modules/`.
   - Wires outputs from upstream modules directly into inputs of downstream modules (forming an implicit dependency graph).
4. **Outputs (`outputs.tf`):**
   - Exposes key runtime values after `apply`: `vpc_id`, `public_subnet_ids`, `private_subnet_ids`, `alb_dns_name`, `app_url`, `asg_name`, `assets_bucket_name`, `app_log_group_name`, and `cloudwatch_dashboard_name`.

### Module Dependency Graph (Creation Order Inside `main.tf`)
```text
aws_cloudwatch_log_group.app
        │
        ├──► vpc ──────────────► security-groups ──► alb ──────┐
        │         │                                   │        ▼
        │         └───────────────────────────────────┼──► compute ──► monitoring
        │                                             │        ▲
        └──► s3-assets ────────► iam ─────────────────┴────────┘
```
*(Independent resources like `vpc` and `s3-assets` are created in parallel; dependent modules wait until upstream outputs are ready.)*

### Phase B: Terraform CLI Execution Lifecycle
5. **`terraform init -reconfigure -backend-config=envs/<env>/backend.hcl`** — Downloads the `hashicorp/aws` provider plugin, initializes local modules, and connects to the S3 state backend.
6. **`terraform validate` & `terraform plan -var-file=envs/<env>/terraform.tfvars`** — Checks syntax/types, acquires the S3 native lockfile (`.tflock`), compares desired HCL state against remote state + live AWS APIs, and outputs an execution diff.
7. **`terraform apply`** — Creates/updates AWS resources in dependency order, writes updated state back to S3, releases the lockfile, and prints `outputs.tf` values.
8. **`terraform destroy`** — Reverses the dependency graph to safely remove all environment resources (the `bootstrap/` state bucket remains protected via `prevent_destroy = true`).

---

## 10. Further Learning

- [Architecture Deep Dive](docs/architecture.md)
- [Remote State & Native S3 Locking Explained](docs/remote-state-locking.md)
- [Troubleshooting Guide](docs/troubleshooting.md)
- [Interview Questions & Scenarios](docs/interview-guide.md)
