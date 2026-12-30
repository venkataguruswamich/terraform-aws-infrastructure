# Infrastructure as Code with Terraform

A complete, modular, multi-tier **AWS infrastructure** provisioned with **Terraform >= 1.10**, featuring a custom multi-AZ VPC, public/private subnets, Internet Gateway, optional NAT Gateway, Application Load Balancer, Auto Scaling EC2 compute with IMDSv2 and SSM Session Manager, least-privilege IAM & Security Groups, S3 asset bucket, **S3 remote state with native S3 lockfiles (`use_lockfile = true`)**, CloudWatch monitoring/logs/alarms, security scanning configs, and a working Python web application with automated tests and Docker support.

---

## 1. Project Introduction & Business Use Case

Manually clicking through the AWS Console causes configuration drift, security mistakes, and unreproducible environments. This project replaces manual setup with version-controlled, reusable **Terraform modules** so you can spin up identical `dev` and `prod` multi-tier environments safely and tear them down cleanly to stop billing.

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
│   ├── vpc/                    # VPC, public/private subnets, IGW, optional NAT, Flow Logs
│   ├── security-groups/        # ALB SG & App SG (port 8080 only; no SSH port 22)
│   ├── iam/                    # EC2 IAM Role, instance profile (SSM + scoped S3 + CW Logs)
│   ├── s3-assets/              # Private encrypted versioned S3 assets bucket (TLS only)
│   ├── alb/                    # ALB, Target Group (/health), HTTP + optional HTTPS redirect
│   ├── compute/                # Launch Template (IMDSv2, gp3), ASG, user_data, CPU scaling
│   └── monitoring/             # CloudWatch Dashboard, 3 Alarms, optional SNS email topic
├── envs/
│   ├── dev/                    # backend.hcl.example & terraform.tfvars.example (no NAT)
│   └── prod/                   # backend.hcl.example & terraform.tfvars.example (NAT + HA)
├── app/                        # Cloud-agnostic Python web app, unit tests & Dockerfile
├── scripts/                    # bootstrap-state, validate, provision, destroy, security-scan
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

All commands below match the actual scripts and flags in `scripts/` and `envs/`.

### Stage 1: Local Testing (Zero Cloud Account Needed)
```bash
git clone https://github.com/venkataguruswamich/terraform-aws-infrastructure.git
cd terraform-aws-infrastructure
chmod +x scripts/*.sh

# 1. Run Python unit tests, terraform fmt/validate (root & bootstrap), and optional tflint
./scripts/validate.sh

# 2. Optional: run local security scans (gitleaks, trivy, checkov if installed)
./scripts/security-scan.sh

# 3. Optional: run the Python web app locally via Docker Compose
cp .env.example .env
docker compose up --build -d
curl -s http://localhost:8080/health
curl -s http://localhost:8080/info
docker compose down
```

### Stage 2: AWS Prerequisites & Authentication
Authenticate with short-lived credentials (AWS SSO, IAM role, or temporary env vars — **never commit keys**). See [Section 6](#6-how-to-generate-credentials--keys-aws-azure--gcp) for full key generation steps across AWS, Azure, and GCP.

```bash
aws sso login   # or configure your IAM role / AWS CLI profile
aws sts get-caller-identity
```

### Stage 3: Remote State Bootstrap (One-Time Setup)
Creates the versioned, AES256-encrypted, TLS-only S3 bucket (`prevent_destroy = true`) for Terraform remote state and native lockfiles (`use_lockfile = true`):

```bash
# Usage: ./scripts/bootstrap-state.sh <globally-unique-tfstate-bucket-name> [aws-region]
./scripts/bootstrap-state.sh my-unique-tfstate-bucket-2026 ap-south-1
```

### Stage 4: Environment Configuration & Provisioning
```bash
cp envs/dev/backend.hcl.example envs/dev/backend.hcl
cp envs/dev/terraform.tfvars.example envs/dev/terraform.tfvars

# Edit envs/dev/backend.hcl and replace:
#   bucket = "replace-with-unique-tfstate-bucket-name"
# with your actual state bucket name.

# Runs: init -reconfigure -> fmt -check -> validate -> plan -out=tfplan-dev -> prompt (yes/no) -> apply
./scripts/provision.sh dev
```

### Stage 5: Verification & Cleanup
```bash
# 1. Test live ALB endpoints
ALB_URL=$(terraform output -raw app_url)
curl -s "${ALB_URL}/health"
curl -s "${ALB_URL}/info"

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

**Can a single Free Tier account run this architecture?** **Yes** on AWS, Azure, and GCP — core compute, storage, networking, and basic monitoring are Free Tier eligible, while managed Layer-7 load balancers and NAT Gateways incur small hourly charges.

### 7.1 AWS (`ap-south-1` — Exact Resource Inventory from `envs/dev/` & `envs/prod/`)

| Module / Resource | `envs/dev` (lab defaults) | `envs/prod` (HA defaults) | Free Tier Status |
| --- | --- | --- | --- |
| **EC2 Compute** (`modules/compute/`) | `1 × t3.micro` (`min=1, desired=1, max=2`) | `2 × t3.small` (`min=2, desired=2, max=6`) | `t3.micro`/`t2.micro`: **Free Tier eligible** (750 hrs/mo); `t3.small`: billed |
| **EBS Root Volume** (`modules/compute/`) | `1 × 20 GB gp3` encrypted | `2 × 20 GB gp3` encrypted | **Free Tier eligible** (up to 30 GB/mo total) |
| **Application Load Balancer** (`modules/alb/`) | `1 × ALB` (HTTP `:80`, optional HTTPS `:443`) | `1 × ALB` (optional ACM TLS redirect) | **Not in Free Tier** (~**$0.025/hr**, ~$18/mo) |
| **NAT Gateway + EIP** (`modules/vpc/`) | **Disabled** (`enable_nat_gateway = false`) | `1 × NAT Gateway + 1 × EIP` (`true`) | **Not in Free Tier** (~**$0.045/hr**, ~$32/mo + data) |
| **VPC, Subnets, IGW, Route Tables, SGs** | `1 VPC`, `2 public` + `2 private` subnets, `1 IGW`, `2 SGs` | Same topology (`10.20.0.0/16`) | **Free** |
| **S3 Buckets** (`modules/s3-assets/`, `bootstrap/`) | `1` assets bucket + `1` state bucket | `1` assets bucket + `1` state bucket | **Free Tier eligible** (5 GB standard storage) |
| **IAM Roles & SSM Session Manager** (`modules/iam/`) | `1` EC2 role + `1` Flow Logs role | Same | **Free** |
| **CloudWatch** (`main.tf`, `vpc/`, `monitoring/`) | `2` log groups (7-day), `3` alarms, `1` dashboard, `0` SNS | `2` log groups (30-day), `3` alarms, `1` dashboard, `1` SNS | **Free Tier eligible** (5 GB logs, 10 alarms, 3 dashboards) |

- **Keep AWS lab cost near $0.00:** Keep `enable_nat_gateway = false` in `dev`, run a single `t3.micro`, and run `./scripts/destroy.sh dev` right after testing (**< $0.10** for a 2-hour session).

### 7.2 Azure (Equivalent Architecture Cost & Free Tier)

| Component | `dev` Equivalent | Free Tier Status | Estimated Cost (24/7) |
| --- | --- | --- | --- |
| **VM / VMSS** | `1 × B1s` (Linux) | **Free Tier eligible** (750 hrs/mo for 12 mo) | **$0/mo** (Free Tier) |
| **OS Disk** | `1 × 30 GB Standard SSD` | **Free Tier eligible** (2 × 64 GB P6 disks) | **$0/mo** (Free Tier) |
| **Azure Application Gateway (L7)** | `1 × Basic/Standard_v2` | **Not in Free Tier** | ~$0.025–$0.25/hr (use Basic Load Balancer for free lab) |
| **NAT Gateway** | Disabled in `dev` | **Not in Free Tier** (~$0.045/hr + data) | **$0/mo** (when disabled) |
| **VNet, Subnets, NSG, Managed Identity** | `1 VNet`, `2+2` subnets | **Always Free** | **$0/mo** |
| **Blob Storage** (assets + TF state) | `2` private containers | **Free Tier eligible** (5 GB LRS) | **< $0.50/mo** |
| **Azure Monitor / Log Analytics** | Basic logs & alerts | **Free Tier eligible** (5 GB ingestion/mo) | **$0/mo** |

- **Keep Azure lab cost near $0.00:** Use the **$200 new-account credit**, disable NAT in `dev`, and run `terraform destroy` immediately after testing.

### 7.3 GCP (Equivalent Architecture Cost & Free Tier)

| Component | `dev` Equivalent | Free Tier Status | Estimated Cost (24/7) |
| --- | --- | --- | --- |
| **Compute Engine / MIG** | `1 × e2-micro` (`us-central1`/`us-east1`/`us-west1`) | **Always Free** (1 `e2-micro` instance/mo) | **$0/mo** (eligible regions) |
| **Boot Disk** | `1 × 20 GB Standard PD` | **Always Free** (up to 30 GB/mo) | **$0/mo** |
| **External Application Load Balancer** | `1 × Global Forwarding Rule` | **Not in Free Tier** (~$0.025/hr) | ~$18/mo + data |
| **Cloud NAT** | Disabled in `dev` | **Not in Free Tier** (~$0.044/hr + data) | **$0/mo** (when disabled) |
| **VPC, Subnets, Firewall Rules, IAM, IAP** | `1 VPC`, `2+2` subnets | **Always Free** | **$0/mo** |
| **Cloud Storage (GCS)** (assets + TF state) | `2` private buckets | **Always Free** (5 GB regional US) | **$0/mo** |
| **Cloud Monitoring & Logging** | Basic logs & alerts | **Always Free** (50 GB logs/mo) | **$0/mo** |

- **Keep GCP lab cost near $0.00:** Use the **$300 new-account credit**, disable Cloud NAT in `dev`, deploy `e2-micro` in a Free Tier US region, and run `terraform destroy` immediately after testing (**< $0.10** for a 2-hour session).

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
