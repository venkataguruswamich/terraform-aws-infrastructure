# Unified AWS Multi-Tier Infrastructure + `cloude-ops` Multi-Cloud Command Center

An end-to-end **Infrastructure as Code (Terraform `>= 1.10`)** and **Full-Stack Multi-Cloud Observability Platform (`cloude-ops`)** in one production-grade repository.

- **Infrastructure Layer (Terraform):** Provisions a hardened, zero-SSH, multi-AZ AWS VPC (`10.20.0.0/16` in `ap-south-1`), public ALB (with optional access logs, ACM HTTPS redirect & WAFv2), private Auto Scaling EC2 compute (`IMDSv2` + `SSM Session Manager`), free **S3 VPC Gateway Endpoint**, optional rotating **KMS CMK**, CloudWatch logs/alarms/dashboard + SNS email alerts, **S3 remote state with native lockfiles (`use_lockfile = true`)**, and automated **GitHub Actions DevSecOps gates** (`fmt`, `validate`, `TFLint`, `Gitleaks`, `Checkov`, `Trivy`).
- **Application Layer (`cloude-ops`):** A dark-mode React 18 + TypeScript + Vite + Tailwind + Recharts + Framer Motion frontend paired with a Python FastAPI + WebSockets + `boto3` backend exposing **Executive Command Center**, **FinOps & Cost Intelligence**, **DevSecOps & Terraform Drift**, **Chaos Engineering & ASG Lab**, and **S3 Artifact Vault & Live Log Explorer** — running seamlessly behind the ALB on port **`8080`** (with `/health` and `/info`).

![Unified AWS Multi-Tier Infrastructure + cloude-ops Command Center](docs/architecture-diagram.png)

> **What Is Infrastructure as Code (IaC) with Terraform?** Instead of clicking buttons manually in the AWS Console ("ClickOps"), Terraform lets you define networks, servers, security rules, and monitoring in version-controlled code files — previewing changes (`terraform plan`), applying them reliably (`terraform apply`), and destroying them cleanly (`terraform destroy`).

---

## 1. Complete Repository Structure & File-by-File Explanation

```text
terraform-aws-infrastructure/
├── versions.tf                                 # Pins Terraform >= 1.10.0 & hashicorp/aws (~> 5.80)
├── backend.tf                                  # S3 remote state + native lockfile (use_lockfile = true)
├── providers.tf                                # AWS provider region & default_tags
├── locals.tf                                   # Computed names, subnet selection & common_tags
├── variables.tf                                # Root inputs, validations & FinOps feature flags
├── main.tf                                     # Root orchestrator wiring all 8 Terraform modules
├── outputs.tf                                  # Exports app_url, alb_dns_name, asg_name, vpc_id, etc.
├── docker-compose.yml                          # Runs unified cloude-ops backend + frontend on port 8080
├── .env.example                                # Safe template for DEMO_MODE, AWS_PROFILE & regions
├── .gitignore                                  # Blocks state, tfplans, .env, tfvars, node_modules, dist
├── .tflint.hcl                                 # TFLint configuration & AWS ruleset
├── .checkov.yaml                               # Checkov IaC policy config & documented lab skips
├── .trivyignore                                # Trivy ignore rules (if needed)
├── bootstrap/
│   └── main.tf                                 # One-time versioned, encrypted S3 state bucket (prevent_destroy = true)
├── modules/
│   ├── vpc/                                    # VPC, 2 public + 2 private subnets, IGW, optional NAT, free S3 endpoint, Flow Logs
│   ├── security-groups/                        # Least-privilege ALB SG & App SG (port 8080 only; zero SSH port 22)
│   ├── iam/                                    # EC2 IAM Role (SSM + scoped S3 + CW Logs + Cost Explorer read)
│   ├── kms/                                    # Optional rotating KMS CMK (S3, CloudWatch Logs, SNS)
│   ├── s3-assets/                              # Private encrypted versioned S3 assets bucket (TLS-only policy)
│   ├── alb/                                    # Hardened ALB, Target Group (/health), optional access logs, HTTPS & WAFv2
│   ├── compute/                                # Launch Template (IMDSv2, gp3), ASG, user_data.sh.tftpl, CPU scaling
│   └── monitoring/                             # CloudWatch Dashboard, 3 Metric Alarms & optional KMS-encrypted SNS topic
├── envs/
│   ├── dev/                                    # Low-cost lab templates (NAT/WAF/KMS off, t3.micro, 1-2 nodes)
│   └── prod/                                   # Hardened HA templates (NAT/logs/KMS on, t3.small, 2-6 nodes)
├── app/
│   ├── start.sh                                # Local dual-service launcher (FastAPI + Vite dev server)
│   ├── backend/
│   │   ├── main.py                             # FastAPI API, WebSocket stream, Chaos simulator & boto3 hooks
│   │   ├── test_main.py                        # Unit & AST contract tests (/health, /info, API routes)
│   │   ├── requirements.txt                    # FastAPI, Uvicorn, boto3, Pydantic, WebSockets
│   │   └── Dockerfile                          # Non-root Python 3.12 container with HEALTHCHECK
│   └── frontend/
│       ├── package.json                        # React 18, TypeScript, Vite, Tailwind, Recharts, Framer Motion
│       ├── Dockerfile                          # Multi-stage unprivileged Nginx container (USER 101, port 8080)
│       ├── nginx.conf                          # Serves SPA & proxies /health, /info, /api/, /ws/ to backend
│       └── src/                                # App, api.ts, types.ts, 5 UI components & 5 dashboard views
├── scripts/
│   ├── bootstrap-state.sh                      # Bootstraps encrypted S3 remote state bucket once
│   ├── build-and-upload.sh                     # Builds React dist/ + packages FastAPI & uploads to S3 assets bucket
│   ├── validate.sh                             # Runs backend tests, fmt, validate & optional tflint
│   ├── security-scan.sh                        # Runs Gitleaks, Trivy & Checkov locally
│   ├── provision.sh                            # Runs init, fmt, validate, plan, confirmation prompt & apply
│   └── destroy.sh                              # Safely tears down an environment (preserves bootstrap bucket)
├── .github/workflows/
│   ├── terraform-ci.yml                        # PR/push CI: tests, fmt, validate, TFLint, Gitleaks, Checkov, Trivy
│   └── terraform-plan-oidc.yml.example         # Passwordless OIDC terraform plan & daily drift detection template
└── docs/                                       # architecture-diagram.png, terraform-code-flow.png & deep-dive guides
```

### Module & Feature-Flag Matrix (`dev` vs. `prod`)
| Module / Flag | `envs/dev` (Low-Cost Lab) | `envs/prod` (Hardened HA) | Purpose |
| --- | --- | --- | --- |
| `enable_nat_gateway` | `false` | `true` | Places `prod` EC2 in private subnets behind NAT; saves hourly cost in `dev` |
| `enable_s3_endpoint` | `true` | `true` | **Free** S3 VPC Gateway Endpoint (zero NAT data-processing fees for S3) |
| `enable_alb_access_logs` | `false` | `true` | Stores ALB HTTP logs in private encrypted, versioned S3 bucket |
| `enable_waf` | `false` | `false` *(set `true` as needed)* | Optional AWS WAFv2 Managed Rules attached to ALB |
| `enable_kms_cmk` | `false` | `true` | Rotating KMS CMK for S3 assets, CloudWatch Logs & SNS alerts |
| `instance_type` / ASG | `t3.micro` (`1–2` nodes) | `t3.small` (`2–6` nodes) | Right-sized learning vs. multi-AZ auto-scaling capacity |
| `force_destroy_buckets` | `true` | `false` | Fast lab teardown vs. accidental deletion protection in `prod` |

---

## 2. End-to-End Execution Workflow

![Terraform Code and Execution Flow](docs/terraform-code-flow.png)

1. **Bootstrap (`bootstrap/main.tf`):** Create the encrypted, versioned S3 remote state bucket once per AWS account (`prevent_destroy = true`).
2. **Validate & Scan (`scripts/validate.sh`, `scripts/security-scan.sh`):** Run `app/backend/` tests, `terraform fmt`, `terraform validate`, `TFLint`, `Gitleaks`, `Checkov`, and `Trivy` before touching AWS.
3. **Provision (`scripts/provision.sh <env>`):** Initializes the S3 backend (`use_lockfile = true`), builds the execution plan, prompts for approval, and creates all 8 modules in dependency order (`vpc` / `s3-assets` / `kms` → `security-groups` / `iam` → `alb` → `compute` → `monitoring`).
4. **Serve & Observe (`cloude-ops` on `:8080`):** The public ALB routes HTTP/HTTPS traffic to private EC2 instances on port `8080` (SG-chained, zero SSH port `22`). The `cloude-ops` FastAPI backend exposes `/health`, `/info`, `/api/*`, and `WS /ws/telemetry`, aggregating AWS (`boto3`), Azure, and GCP metrics into one UI.
5. **Teardown (`scripts/destroy.sh <env>`):** Reverses the dependency graph to destroy all chargeable environment resources cleanly while keeping the protected `bootstrap/` S3 state bucket intact.

---

## 3. Step-by-Step Deployment Guides

### 3.1 Local Deployment (Ubuntu / RHEL — Zero Cloud Cost)

<details open>
<summary><b>🐳 Option A: Unified Docker Compose (Recommended — Port 8080)</b></summary>

```bash
git clone https://github.com/venkataguruswamich/terraform-aws-infrastructure.git
cd terraform-aws-infrastructure
chmod +x scripts/*.sh app/start.sh

cp .env.example .env
# DEMO_MODE=true runs immediately with zero cloud keys required.
# Set DEMO_MODE=false + AWS_PROFILE=terraform-proc for live AWS boto3 telemetry.

docker compose up --build -d
docker compose ps

# Verify backend proxy endpoints & open UI
curl -i http://localhost:8080/health
curl -i http://localhost:8080/info
# Dashboard UI: http://localhost:8080

docker compose down
```

</details>

<details>
<summary><b>⚡ Option B: Native Local Dev Mode (<code>./app/start.sh</code>)</b></summary>

```bash
cd terraform-aws-infrastructure
DEMO_MODE=true ./app/start.sh
```
- **React/Vite Dashboard:** `http://localhost:5173`
- **FastAPI Swagger Docs:** `http://localhost:8000/docs`
- **Health Check:** `http://localhost:8000/health`

</details>

<details>
<summary><b>🛡️ Option C: Local Validation & Security Scans</b></summary>

```bash
./scripts/validate.sh       # Runs app/backend tests, fmt, validate (root & bootstrap) & optional tflint
./scripts/security-scan.sh  # Runs gitleaks, trivy & checkov (if installed)
```

</details>

---

### 3.2 AWS Deployment (`dev` & `prod`)

<details open>
<summary><b>🔐 Step 1: Generate AWS Access Key / Profile & Verify Identity</b></summary>

Prefer **AWS SSO / IAM Role** in production. For local CLI access:
1. AWS Console → **IAM → Users → Create user** (e.g., `cloude-ops-deployer`).
2. Attach least-privilege permissions (or `ReadOnlyAccess` for `DEMO_MODE=false` telemetry; deploy permissions for Terraform).
3. **Security credentials → Create access key → CLI**, then configure outside Git (`~/.aws/credentials`):

```bash
export AWS_PROFILE="terraform-proc"
aws configure --profile "${AWS_PROFILE}"
# Region: ap-south-1 | Output: json

aws sts get-caller-identity --profile "${AWS_PROFILE}"
```
*(No SSH key pair is required — port `22` is completely disabled; instances are accessed via **SSM Session Manager**.)*

</details>

<details>
<summary><b>🪣 Step 2: Bootstrap the Remote State S3 Bucket (One-Time)</b></summary>

```bash
./scripts/bootstrap-state.sh <YOUR_UNIQUE_TFSTATE_BUCKET> ap-south-1
```

Creates the versioned, AES256-encrypted, TLS-only state bucket with lifecycle cleanup and `prevent_destroy = true`.

</details>

<details>
<summary><b>⚙️ Step 3: Configure Environment Files (<code>dev</code> or <code>prod</code>)</b></summary>

```bash
# For dev (low-cost lab — NAT/WAF/KMS off, t3.micro, 1-2 nodes):
cp envs/dev/backend.hcl.example envs/dev/backend.hcl
cp envs/dev/terraform.tfvars.example envs/dev/terraform.tfvars

# OR for prod (hardened HA — NAT/logs/KMS on, t3.small, 2-6 nodes):
cp envs/prod/backend.hcl.example envs/prod/backend.hcl
cp envs/prod/terraform.tfvars.example envs/prod/terraform.tfvars

# Edit backend.hcl and set bucket = "<YOUR_UNIQUE_TFSTATE_BUCKET>"
# Edit terraform.tfvars:
#   - project_name MUST use lowercase letters, numbers, and hyphens (-) ONLY (never underscores '_')
#     Example: project_name = "cloude-ops" (required for valid S3 bucket & ALB names)
#   - For prod, set alarm_email = "<YOUR_ALERT_EMAIL>"
```

</details>

<details>
<summary><b>🚢 Step 4: Initialize, Plan & Apply Infrastructure</b></summary>

```bash
# Wrapper script runs: init -reconfigure -> fmt -check -> validate -> plan -> confirm (yes/no) -> apply
./scripts/provision.sh prod     # or: ./scripts/provision.sh dev
```

Or run manually:
```bash
terraform init -reconfigure -backend-config=envs/prod/backend.hcl
terraform fmt -check -recursive
terraform validate
terraform plan -var-file=envs/prod/terraform.tfvars -out=tfplan-prod
terraform apply tfplan-prod && rm -f tfplan-prod

# Build React 18 frontend + package FastAPI backend & upload to private S3 assets bucket
./scripts/build-and-upload.sh "$(terraform output -raw assets_bucket_name)" "${AWS_PROFILE}" ap-south-1

# Trigger a rolling ASG refresh so every EC2 instance boots the full cloude-ops dashboard on :8080
aws autoscaling start-instance-refresh \
  --auto-scaling-group-name "$(terraform output -raw asg_name)" \
  --region ap-south-1 --profile "${AWS_PROFILE}" \
  --preferences '{"MinHealthyPercentage":50,"InstanceWarmup":90}'
```

> **How EC2 Boots the Full Dashboard:** `modules/compute/user_data.sh.tftpl` downloads `s3://<YOUR_ASSETS_BUCKET>/releases/cloude-ops-latest.tar.gz` via the **free S3 VPC Gateway Endpoint** (zero NAT data charges, zero SSH port `22`, IMDSv2 enforced), installs Python dependencies into `/opt/webapp/.venv`, and runs `uvicorn main:app` via `systemd` — serving the complete **React 18 + Vite + Tailwind + Recharts** UI, `/health`, `/info`, `/api/*`, and `WS /ws/telemetry` on port **`8080`**.

</details>

<details>
<summary><b>✅ Step 5: Verify ALB Endpoints, ASG Targets, SSM & Monitoring</b></summary>

```bash
ALB_DNS_NAME=$(terraform output -raw alb_dns_name)
curl -i "http://${ALB_DNS_NAME}/health"   # Expected: HTTP 200 {"status": "UP", "service": "cloude-ops", ...}
curl -i "http://${ALB_DNS_NAME}/info"

# Verify ASG instances
ASG_NAME=$(terraform output -raw asg_name)
aws autoscaling describe-auto-scaling-groups \
  --auto-scaling-group-names "${ASG_NAME}" \
  --region ap-south-1 --profile "${AWS_PROFILE}" \
  --query 'AutoScalingGroups[0].Instances[*].[InstanceId,AvailabilityZone,LifecycleState,HealthStatus]' \
  --output table

# Optional: connect via SSM Session Manager (no SSH port 22!)
INSTANCE_ID=$(aws autoscaling describe-auto-scaling-groups \
  --auto-scaling-group-names "${ASG_NAME}" \
  --region ap-south-1 --profile "${AWS_PROFILE}" \
  --query 'AutoScalingGroups[0].Instances[0].InstanceId' --output text)
aws ssm start-session --target "${INSTANCE_ID}" --region ap-south-1 --profile "${AWS_PROFILE}"
```
- **CloudWatch Dashboard:** `terraform output -raw cloudwatch_dashboard_name`
- **App Logs:** `terraform output -raw app_log_group_name` (`/aws/ec2/<prefix>-webapp`)
- **VPC Flow Logs:** `/aws/vpc/<prefix>-flow-logs`
- **SNS Alerts:** Recipient **must click "Confirm subscription"** in the AWS confirmation email before alerts deliver.
- **HTTPS (Optional Later):** Request an ACM certificate in `ap-south-1`, point DNS to `alb_dns_name`, set `certificate_arn` in `envs/prod/terraform.tfvars`, and re-apply to enable TLS `443` + HTTP→HTTPS `301` redirect.

</details>

<details>
<summary><b>🧹 Step 6: Safe Cleanup (Stop Billing!)</b></summary>

```bash
# Destroys root infrastructure cleanly; keeps protected bootstrap S3 state bucket intact.
./scripts/destroy.sh prod    # Type 'prod' when prompted
```
- **Do not** manually delete resources in the AWS Console (causes state drift).
- If `force_destroy_buckets = false`, empty objects inside the S3 assets / ALB logs buckets first.
- Verify no leftover VPC, ALB, NAT Gateway, ASG, EC2, or security group remains in `ap-south-1`.
- Never delete the `bootstrap/` S3 state bucket while any environment is still using it.

</details>

---

### 3.3 Azure Deployment Guide (`dev` & `prod` — Porting Equivalent)

<details open>
<summary><b>🔐 Step 1: Generate Azure Service Principal / Credentials & Set Up on Local Laptop</b></summary>

1. Install Azure CLI (`az`) on your laptop and log in interactively:
   ```bash
   az version
   az login
   SUB_ID=$(az account show --query id -o tsv)
   echo "Subscription ID: ${SUB_ID}"
   ```
2. Create a **Service Principal** with least-privilege access (never commit these credentials to Git):
   ```bash
   az ad sp create-for-rbac \
     --name "cloude-ops-terraform-sp" \
     --role="Contributor" \
     --scopes="/subscriptions/${SUB_ID}"
   ```
   *(For read-only `cloude-ops` telemetry mode only, use `--role="Reader"` and also assign `"Cost Management Reader"`.)*
3. Configure the returned values on your local laptop (in your shell profile or an untracked `.env` file outside Git):
   ```bash
   export ARM_CLIENT_ID="<appId>"
   export ARM_CLIENT_SECRET="<password>"
   export ARM_TENANT_ID="<tenant>"
   export ARM_SUBSCRIPTION_ID="${SUB_ID}"

   # Verify identity works
   az account show --output table
   ```
4. **SSH Key Pair?** Prefer **Azure Bastion / VM Run Command** (no public SSH port `22`). If SSH is required in a lab, generate outside Git via `ssh-keygen -t ed25519 -f ~/.ssh/azure_cloude_ops`.

</details>

<details>
<summary><b>🪣 Step 2: Bootstrap Azure Blob Remote State Storage (One-Time)</b></summary>

```bash
export AZ_STATE_RG="cloude-ops-tfstate-rg"
export AZ_LOCATION="centralindia"
export AZ_STORAGE_ACCT="cloudeopstfstate$RANDOM"   # globally unique, lowercase, 3-24 chars
export AZ_CONTAINER="tfstate"

az group create --name "${AZ_STATE_RG}" --location "${AZ_LOCATION}"

az storage account create \
  --name "${AZ_STORAGE_ACCT}" \
  --resource-group "${AZ_STATE_RG}" \
  --location "${AZ_LOCATION}" \
  --sku Standard_LRS \
  --encryption-services blob \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false

az storage account blob-service-properties update \
  --account-name "${AZ_STORAGE_ACCT}" \
  --resource-group "${AZ_STATE_RG}" \
  --enable-versioning true

az storage container create \
  --name "${AZ_CONTAINER}" \
  --account-name "${AZ_STORAGE_ACCT}" \
  --auth-mode login
```

</details>

<details>
<summary><b>⚙️ Step 3: Configure Provider, Backend & Environment Files</b></summary>

1. Swap `hashicorp/aws` in `versions.tf` / `providers.tf` for `hashicorp/azurerm`:
   ```hcl
   terraform {
     required_version = ">= 1.10.0"
     required_providers {
       azurerm = {
         source  = "hashicorp/azurerm"
         version = "~> 4.0"
       }
     }
   }

   provider "azurerm" {
     features {}
     subscription_id = var.subscription_id
   }
   ```
2. Replace `backend "s3"` in `backend.tf` with Azure Blob remote state (native lease locking):
   ```hcl
   terraform {
     backend "azurerm" {}
   }
   ```
3. Create `envs/prod/backend.hcl` (gitignored):
   ```hcl
   resource_group_name  = "cloude-ops-tfstate-rg"
   storage_account_name = "<YOUR_STORAGE_ACCOUNT_NAME>"
   container_name       = "tfstate"
   key                  = "prod/terraform.tfstate"
   ```
4. **Module Mapping (AWS → Azure):** `vpc` → **VNet + NAT Gateway**, `security-groups` → **NSG**, `iam` → **Managed Identity + RBAC**, `s3-assets` → **Blob Container**, `alb` → **Application Gateway**, `compute` → **VMSS**, `monitoring` → **Azure Monitor + Log Analytics**. The `app/` (`cloude-ops`) layer stays **100% unchanged**.

</details>

<details>
<summary><b>🚢 Step 4: Initialize, Plan & Apply Infrastructure</b></summary>

```bash
terraform init -reconfigure -backend-config=envs/prod/backend.hcl
terraform fmt -check -recursive
terraform validate
terraform plan -var-file=envs/prod/terraform.tfvars -out=tfplan-azure-prod
terraform apply tfplan-azure-prod && rm -f tfplan-azure-prod
```

</details>

<details>
<summary><b>✅ Step 5: Verify App Endpoints, VMSS Nodes, Access & Monitoring</b></summary>

```bash
APP_GW_HOST=$(terraform output -raw app_url)
curl -i "${APP_GW_HOST}/health"   # Expected: HTTP 200 {"status": "UP", "service": "cloude-ops", ...}
curl -i "${APP_GW_HOST}/info"

# List VMSS instances
az vmss list-instances --resource-group <YOUR_APP_RG> --name <YOUR_VMSS_NAME> --output table

# Check Application Gateway backend health
az network application-gateway show-backend-health \
  --resource-group <YOUR_APP_RG> --name <YOUR_APPGW_NAME> --output table

# Passwordless command execution (no SSH port 22!)
az vmss run-command invoke \
  --resource-group <YOUR_APP_RG> --name <YOUR_VMSS_NAME> \
  --instance-id 0 --command-id RunShellScript \
  --scripts "curl -s http://127.0.0.1:8080/health"
```
- **Logs & Alerts:** Open **Azure Portal → Monitor → Log Analytics workspaces** and **Alerts → Action groups** (confirm any alert email subscription).

</details>

<details>
<summary><b>🧹 Step 6: Safe Cleanup (Stop Billing!)</b></summary>

```bash
terraform init -reconfigure -backend-config=envs/prod/backend.hcl
terraform destroy -var-file=envs/prod/terraform.tfvars

# For Azure Container Apps / lab demos only:
# az group delete --name cloude-ops-rg --yes --no-wait
```
- Keep the `cloude-ops-tfstate-rg` storage account until all environments using it are destroyed.

</details>

<details>
<summary><b>🛠️ Step 7: Azure Troubleshooting Guide</b></summary>

| Error / Symptom | Root Cause | Fix |
| --- | --- | --- |
| `Error: building AzureRM Client: please ensure you have installed Azure CLI / set ARM_*` | Missing or expired credentials | Re-run `az login` or verify `ARM_CLIENT_ID`, `ARM_CLIENT_SECRET`, `ARM_TENANT_ID`, `ARM_SUBSCRIPTION_ID` are exported |
| `AuthorizationFailed: does not have authorization to perform action` | Service Principal lacks role scope | Assign `Contributor` (for Terraform deploy) or `Reader` + `Cost Management Reader` (for telemetry) on `/subscriptions/<SUB_ID>` |
| `StorageAccountAlreadyTaken` | Azure storage account name is globally taken | Use a unique lowercase name (3–24 alphanumeric chars, no hyphens) |
| `LeaseAlreadyPresent` on `terraform plan/apply` | Previous run crashed leaving a Blob state lock | Verify no teammate is running Terraform, then run `terraform force-unlock <LOCK_ID>` or break the blob lease in Azure Portal |
| `App Gateway backend shows Unhealthy` | NSG blocks health probe or app not listening on `:8080` | Allow `AzureLoadBalancer` tag + port `8080` in NSG; verify app with `az vmss run-command invoke` |
| `QuotaExceeded / SkuNotAvailable` | Region lacks `B1s`/`Standard_B2s` capacity | Switch `location` (e.g., `centralindia`, `eastus`, `westeurope`) or pick another available VM SKU |

</details>

---

### 3.4 GCP Deployment Guide (`dev` & `prod` — Porting Equivalent)

<details open>
<summary><b>🔐 Step 1: Generate GCP Service Account Key / ADC & Set Up on Local Laptop</b></summary>

1. Install Google Cloud SDK (`gcloud`) on your laptop and authenticate:
   ```bash
   gcloud version
   gcloud auth login
   gcloud config set project <YOUR_PROJECT_ID>
   ```
2. **Option A (Recommended — No JSON Key File Needed):**
   ```bash
   gcloud auth application-default login
   gcloud auth application-default set-quota-project <YOUR_PROJECT_ID>
   ```
3. **Option B (Service Account JSON Key — For Automation / CI):**
   ```bash
   gcloud iam service-accounts create cloude-ops-deployer \
     --display-name="cloude-ops Terraform Deployer"

   gcloud projects add-iam-policy-binding <YOUR_PROJECT_ID> \
     --member="serviceAccount:cloude-ops-deployer@<YOUR_PROJECT_ID>.iam.gserviceaccount.com" \
     --role="roles/editor"

   # Save key OUTSIDE your Git repository!
   mkdir -p ~/.config/gcp
   gcloud iam service-accounts keys create ~/.config/gcp/cloude-ops-key.json \
     --iam-account="cloude-ops-deployer@<YOUR_PROJECT_ID>.iam.gserviceaccount.com"

   export GOOGLE_APPLICATION_CREDENTIALS="$HOME/.config/gcp/cloude-ops-key.json"
   ```
   *(For read-only `cloude-ops` telemetry mode only, grant `roles/viewer` and `roles/billing.viewer` instead of `roles/editor`.)*
4. Enable required GCP APIs once:
   ```bash
   gcloud services enable compute.googleapis.com storage.googleapis.com \
     iam.googleapis.com logging.googleapis.com monitoring.googleapis.com \
     iap.googleapis.com run.googleapis.com
   ```

</details>

<details>
<summary><b>🪣 Step 2: Bootstrap GCS Remote State Bucket (One-Time)</b></summary>

```bash
export GCP_PROJECT_ID="<YOUR_PROJECT_ID>"
export GCP_REGION="asia-south1"
export GCP_STATE_BUCKET="cloude-ops-tfstate-${GCP_PROJECT_ID}"

gcloud storage buckets create "gs://${GCP_STATE_BUCKET}" \
  --project="${GCP_PROJECT_ID}" \
  --location="${GCP_REGION}" \
  --uniform-bucket-level-access \
  --public-access-prevention

gcloud storage buckets update "gs://${GCP_STATE_BUCKET}" --versioning
```

</details>

<details>
<summary><b>⚙️ Step 3: Configure Provider, Backend & Environment Files</b></summary>

1. Swap `hashicorp/aws` in `versions.tf` / `providers.tf` for `hashicorp/google`:
   ```hcl
   terraform {
     required_version = ">= 1.10.0"
     required_providers {
       google = {
         source  = "hashicorp/google"
         version = "~> 6.0"
       }
     }
   }

   provider "google" {
     project = var.gcp_project_id
     region  = var.gcp_region
   }
   ```
2. Replace `backend "s3"` in `backend.tf` with GCS remote state (native locking):
   ```hcl
   terraform {
     backend "gcs" {}
   }
   ```
3. Create `envs/prod/backend.hcl` (gitignored):
   ```hcl
   bucket = "cloude-ops-tfstate-<YOUR_PROJECT_ID>"
   prefix = "prod/terraform"
   ```
4. **Module Mapping (AWS → GCP):** `vpc` → **VPC + Cloud Router/NAT**, `security-groups` → **VPC Firewall Rules**, `iam` → **Service Account + IAP**, `s3-assets` → **GCS Bucket**, `alb` → **Global External Application LB**, `compute` → **Managed Instance Group (MIG)**, `monitoring` → **Cloud Monitoring & Logging**. The `app/` (`cloude-ops`) layer deploys **100% unchanged**.

</details>

<details>
<summary><b>🚢 Step 4: Initialize, Plan & Apply Infrastructure</b></summary>

```bash
terraform init -reconfigure -backend-config=envs/prod/backend.hcl
terraform fmt -check -recursive
terraform validate
terraform plan -var-file=envs/prod/terraform.tfvars -out=tfplan-gcp-prod
terraform apply tfplan-gcp-prod && rm -f tfplan-gcp-prod
```

</details>

<details>
<summary><b>✅ Step 5: Verify App Endpoints, MIG Instances, IAP Access & Monitoring</b></summary>

```bash
LB_URL=$(terraform output -raw app_url)
curl -i "${LB_URL}/health"   # Expected: HTTP 200 {"status": "UP", "service": "cloude-ops", ...}
curl -i "${LB_URL}/info"

# Verify Managed Instance Group (MIG) instances
gcloud compute instance-groups managed list-instances <YOUR_MIG_NAME> --region=asia-south1

# Verify Load Balancer backend health
gcloud compute backend-services get-health <YOUR_BACKEND_SERVICE> --global

# Secure access via Identity-Aware Proxy (no public SSH port 22!)
gcloud compute ssh <INSTANCE_NAME> --zone=asia-south1-a --tunnel-through-iap
```
- **Logs & Alerts:** Open **GCP Console → Logging → Logs Explorer** and **Monitoring → Dashboards / Alerting**.

</details>

<details>
<summary><b>🧹 Step 6: Safe Cleanup (Stop Billing!)</b></summary>

```bash
terraform init -reconfigure -backend-config=envs/prod/backend.hcl
terraform destroy -var-file=envs/prod/terraform.tfvars

# For serverless Cloud Run deployments:
# gcloud run services delete cloude-ops-backend --region=asia-south1
# gcloud run services delete cloude-ops-frontend --region=asia-south1
```
- Retain `gs://cloude-ops-tfstate-<YOUR_PROJECT_ID>` until all environments using it are destroyed.

</details>

<details>
<summary><b>🛠️ Step 7: GCP Troubleshooting Guide</b></summary>

| Error / Symptom | Root Cause | Fix |
| --- | --- | --- |
| `Error: google: could not find default credentials` | ADC or `GOOGLE_APPLICATION_CREDENTIALS` not set | Run `gcloud auth application-default login` or export `GOOGLE_APPLICATION_CREDENTIALS="$HOME/.config/gcp/cloude-ops-key.json"` |
| `API has not been used in project or is disabled` | Required GCP API not enabled | Run `gcloud services enable compute.googleapis.com storage.googleapis.com iam.googleapis.com logging.googleapis.com monitoring.googleapis.com` |
| `PermissionDenied (403)` | Service account lacks IAM role | Grant `roles/editor` (deploy) or `roles/viewer` + `roles/billing.viewer` (telemetry) via `gcloud projects add-iam-policy-binding` |
| `Error acquiring the state lock` | Interrupted Terraform run left `.tflock` in GCS | Confirm no active run exists, then run `terraform force-unlock <LOCK_ID>` |
| `LB returns 502 / Unhealthy backends` | Firewall blocks Google health-check CIDRs | Allow TCP `8080` from `35.191.0.0/16` and `130.211.0.0/22` in VPC Firewall Rules |
| `QUOTA_EXCEEDED` on `e2-micro` / CPUs | Project regional quota reached | Switch `region` or request a quota increase in **IAM & Admin → Quotas** |

</details>

---

## 4. Multi-Cloud Cost & Free Tier Comparison

> **Cost Notice:** The complete **AWS `prod` stack is NOT free** (ALB, NAT Gateway + data processing, `t3.small` EC2, EBS, KMS CMK, optional WAFv2, and CloudWatch beyond allowances incur charges). Always deploy only when needed and run `./scripts/destroy.sh <env>` immediately after testing.

| Environment / Cloud | Free Tier Eligible Components | Billed Components | Indicative Monthly (24/7) |
| --- | --- | --- | --- |
| **Local (`docker compose` / `start.sh`)** | **100% Free** | None | **$0.00/mo** |
| **AWS `dev` (low-cost lab)** | `1 × t3.micro` (750 hrs), 20 GB `gp3`, S3 (5 GB), Free S3 Endpoint, basic CloudWatch, VPC/IAM/SSM | **ALB** (~$0.025/hr + LCU); NAT/WAF/KMS are **disabled** | **~$18–$20/mo** *(destroy after lab to stay near $0)* |
| **AWS `prod` (HA)** | Free S3 Endpoint, base VPC/IAM/SSM | **ALB**, **NAT Gateway** + data, `2 × t3.small`, 40 GB `gp3`, **KMS CMK** (~$1/mo), ALB logs, CloudWatch/SNS, optional **WAFv2** | **Billed** *(verify exact rates in AWS Pricing Calculator)* |
| **Azure equivalent (`dev`)** | `B1s` (750 hrs), P6 disk, VNet/NSG, 5 GB Blob & Monitor | **Application Gateway** (or Basic LB), **NAT Gateway** (if enabled) | **~$18–$30/mo** *(if L7 App GW runs 24/7)* |
| **GCP equivalent (`dev`)** | `e2-micro` (US regions), 30 GB PD, VPC/IAM/IAP, 5 GB GCS, 50 GB logs | **External App LB** (~$0.025/hr), **Cloud NAT** (if enabled) | **~$0–$20/mo** *(Cloud Run serverless stays near $0)* |

**Top FinOps Tips:** Keep `enable_nat_gateway = false`, `enable_waf = false`, and `enable_kms_cmk = false` in `dev`; keep the **free S3 VPC Gateway Endpoint** (`enable_s3_endpoint = true`) enabled everywhere; and destroy cloud lab stacks immediately after demos.

---

## 5. Further Learning
- [Architecture Deep Dive](docs/architecture.md)
- [Remote State & Native S3 Locking Explained](docs/remote-state-locking.md)
- [Troubleshooting Guide](docs/troubleshooting.md)
- [Interview Questions & Scenarios](docs/interview-guide.md)
