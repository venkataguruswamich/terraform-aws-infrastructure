"""cloude-ops Multi-Cloud Command Center — FastAPI Backend with WebSocket Telemetry."""

import asyncio
import os
import random
import socket
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

CloudFilter = Literal["all", "aws", "gcp", "azure"]
EnvFilter = Literal["prod", "staging", "dev"]

DEMO_MODE = os.environ.get("DEMO_MODE", "true").lower() == "true"
AWS_PROFILE = os.environ.get("AWS_PROFILE", "terraform-proc")
AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")

app = FastAPI(
    title="cloude-ops Multi-Cloud Command Center API",
    version="1.0.0",
    description="Real-time observability, FinOps, DevSecOps drift, and chaos simulation API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# In-memory Chaos & ASG Scaling State
# ---------------------------------------------------------------------------
class ChaosState:
    def __init__(self) -> None:
        self.active: bool = False
        self.target_cloud: str = "aws"
        self.cpu_target_percent: int = 38
        self.current_cpu: float = 38.4
        self.current_memory: float = 54.2
        self.current_net_mbps: float = 142.0
        self.ends_at: float = 0.0
        self.min_nodes: int = 2
        self.desired_nodes: int = 2
        self.max_nodes: int = 6
        self.cooldown_sec: int = 0
        self.events: List[Dict[str, str]] = [
            {
                "timestamp": (datetime.now(timezone.utc) - timedelta(minutes=18)).strftime("%H:%M:%S UTC"),
                "severity": "INFO",
                "cloud": "AWS",
                "message": "ASG health check passed: 2/2 targets healthy in ap-south-1a & ap-south-1b.",
            },
            {
                "timestamp": (datetime.now(timezone.utc) - timedelta(minutes=9)).strftime("%H:%M:%S UTC"),
                "severity": "INFO",
                "cloud": "SYSTEM",
                "message": "Terraform remote state drift check completed — 0 unexpected changes.",
            },
        ]

    def tick(self) -> Dict[str, Any]:
        now = time.time()
        if self.active and now >= self.ends_at:
            self.active = False
            self.cpu_target_percent = 36
            self.cooldown_sec = 45
            self._log("INFO", self.target_cloud.upper(), "Chaos injection completed. Cooling down ASG targets.")

        target_cpu = float(self.cpu_target_percent if self.active else 36)
        self.current_cpu += (target_cpu - self.current_cpu) * 0.28 + random.uniform(-2.1, 2.1)
        self.current_cpu = max(8.0, min(99.0, self.current_cpu))

        target_mem = 52.0 + (self.current_cpu - 35.0) * 0.42
        self.current_memory += (target_mem - self.current_memory) * 0.25 + random.uniform(-1.0, 1.0)
        self.current_memory = max(22.0, min(96.0, self.current_memory))

        self.current_net_mbps = max(
            40.0, 110.0 + self.current_cpu * 3.1 + random.uniform(-18.0, 22.0)
        )

        # Auto-scaling logic (scale out > 70%, scale in < 42%)
        prev_nodes = self.desired_nodes
        if self.current_cpu >= 84.0 and self.desired_nodes < self.max_nodes:
            self.desired_nodes = min(self.max_nodes, self.desired_nodes + 2)
            self._log(
                "WARN",
                self.target_cloud.upper(),
                f"CloudWatch Alarm [asg-high-cpu] triggered ({self.current_cpu:.1f}%). Scaling {prev_nodes} → {self.desired_nodes} nodes.",
            )
        elif self.current_cpu >= 70.0 and self.desired_nodes < 4:
            self.desired_nodes = 4
            self._log(
                "WARN",
                self.target_cloud.upper(),
                f"CPU threshold 70% breached ({self.current_cpu:.1f}%). Scaling out {prev_nodes} → {self.desired_nodes} nodes.",
            )
        elif not self.active and self.current_cpu < 42.0 and self.desired_nodes > self.min_nodes:
            if self.cooldown_sec <= 0:
                self.desired_nodes = max(self.min_nodes, self.desired_nodes - 1)
                self._log(
                    "INFO",
                    self.target_cloud.upper(),
                    f"CPU stabilized ({self.current_cpu:.1f}%). Scaling in {prev_nodes} → {self.desired_nodes} nodes.",
                )
        if self.cooldown_sec > 0:
            self.cooldown_sec = max(0, self.cooldown_sec - 2)

        return {
            "time": datetime.now(timezone.utc).strftime("%H:%M:%S"),
            "cpu": round(self.current_cpu, 1),
            "memory": round(self.current_memory, 1),
            "network_mbps": round(self.current_net_mbps, 1),
            "active_nodes": self.desired_nodes,
            "min_nodes": self.min_nodes,
            "max_nodes": self.max_nodes,
            "chaos_active": self.active,
            "cooldown_sec": self.cooldown_sec,
            "target_cloud": self.target_cloud,
            "events": self.events[:15],
        }

    def _log(self, severity: str, cloud: str, message: str) -> None:
        self.events.insert(
            0,
            {
                "timestamp": datetime.now(timezone.utc).strftime("%H:%M:%S UTC"),
                "severity": severity,
                "cloud": cloud,
                "message": message,
            },
        )
        self.events = self.events[:30]


chaos_state = ChaosState()


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------
class ChaosRequest(BaseModel):
    target_cloud: Literal["aws", "gcp", "azure"] = "aws"
    cpu_target_percent: int = Field(ge=15, le=99, default=88)
    duration_sec: int = Field(ge=10, le=300, default=45)


class HealthResponse(BaseModel):
    status: str
    service: str
    mode: str
    region: str


# ---------------------------------------------------------------------------
# Optional Live AWS Telemetry via boto3 (when DEMO_MODE=false)
# ---------------------------------------------------------------------------
def _get_boto3_session():
    import boto3  # type: ignore

    try:
        return boto3.Session(profile_name=AWS_PROFILE, region_name=AWS_REGION)
    except Exception:
        return boto3.Session(region_name=AWS_REGION)


def _fetch_live_aws_asg() -> Optional[Dict[str, Any]]:
    if DEMO_MODE:
        return None
    try:
        session = _get_boto3_session()
        asg = session.client("autoscaling")
        resp = asg.describe_auto_scaling_groups()
        groups = resp.get("AutoScalingGroups", [])
        if not groups:
            return None
        g = groups[0]
        return {
            "active_nodes": len(g.get("Instances", [])),
            "min_nodes": g.get("MinSize", 2),
            "max_nodes": g.get("MaxSize", 6),
            "asg_name": g.get("AutoScalingGroupName", "unknown"),
        }
    except Exception:
        return None


def _fetch_live_aws_cost_usd() -> Optional[float]:
    if DEMO_MODE:
        return None
    try:
        session = _get_boto3_session()
        ce = session.client("ce", region_name="us-east-1")
        end_dt = datetime.now(timezone.utc).date()
        start_dt = end_dt.replace(day=1)
        if start_dt == end_dt:
            start_dt = end_dt - timedelta(days=1)
        resp = ce.get_cost_and_usage(
            TimePeriod={"Start": start_dt.isoformat(), "End": end_dt.isoformat()},
            Granularity="MONTHLY",
            Metrics=["UnblendedCost"],
        )
        amt = resp["ResultsByTime"][0]["Total"]["UnblendedCost"]["Amount"]
        return round(float(amt), 2)
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Helper Data Builders
# ---------------------------------------------------------------------------
def _telemetry_history(env: str) -> List[Dict[str, Any]]:
    now = datetime.now(timezone.utc)
    env_mult = {"prod": 1.0, "staging": 0.72, "dev": 0.48}.get(env, 1.0)
    points = []
    for i in range(29, -1, -1):
        t = (now - timedelta(minutes=i * 2)).strftime("%H:%M")
        base_cpu = 34.0 * env_mult + (chaos_state.current_cpu - 36.0) * (1.0 if i < 3 else 0.15)
        cpu = max(8.0, min(98.0, base_cpu + random.uniform(-6.0, 7.5)))
        mem = max(20.0, min(95.0, 50.0 * env_mult + cpu * 0.32 + random.uniform(-3.0, 3.0)))
        net = max(30.0, 95.0 * env_mult + cpu * 2.8 + random.uniform(-22.0, 25.0))
        points.append({
            "time": t,
            "cpu": round(cpu, 1),
            "memory": round(mem, 1),
            "network_mbps": round(net, 1),
        })
    return points


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="UP",
        service="cloude-ops",
        mode="demo" if DEMO_MODE else "live-aws",
        region=AWS_REGION,
    )


@app.get("/info")
async def info() -> Dict[str, Any]:
    return {
        "service": "cloude-ops",
        "environment": os.environ.get("APP_ENV", "prod"),
        "region": AWS_REGION,
        "mode": "demo" if DEMO_MODE else "live-aws",
        "hostname": socket.gethostname(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/overview")
async def get_overview(
    cloud: CloudFilter = Query("all"),
    env: EnvFilter = Query("prod"),
) -> Dict[str, Any]:
    live_asg = _fetch_live_aws_asg()
    live_cost = _fetch_live_aws_cost_usd()

    scale_map = {"prod": 1.0, "staging": 0.65, "dev": 0.35}
    mult = scale_map.get(env, 1.0)

    daily_by_cloud = {
        "aws": round((live_cost / 30.0) if live_cost else 2.85 * mult, 2),
        "gcp": round(1.62 * mult, 2),
        "azure": round(1.94 * mult, 2),
    }
    daily_burn = (
        round(sum(daily_by_cloud.values()), 2)
        if cloud == "all"
        else daily_by_cloud[cloud]
    )

    active_nodes = live_asg["active_nodes"] if (live_asg and cloud in ("all", "aws")) else chaos_state.desired_nodes
    max_nodes = live_asg["max_nodes"] if live_asg else chaos_state.max_nodes

    fleet_types = {
        "all": "t3.small / e2-small / B2s",
        "aws": "t3.small (AL2023)",
        "gcp": "e2-small (COS)",
        "azure": "Standard_B2s (Ubuntu)",
    }

    topology_nodes = [
        {
            "id": "dns",
            "title": "Global DNS",
            "subtitle": "Route53 / Cloud DNS",
            "cloud": "all",
            "status": "healthy",
            "cidr": "Anycast Edge",
            "ports": "53 (UDP/TCP), 443",
            "latency_ms": 11,
            "rules": ["Health-checked failover routing", "TLS 1.3 edge termination"],
        },
        {
            "id": "alb",
            "title": "App Load Balancer",
            "subtitle": "Port 80 / 8080",
            "cloud": "aws",
            "status": "healthy",
            "cidr": "10.20.1.0/24",
            "ports": "80 -> 8080 (SG chained)",
            "latency_ms": 18,
            "rules": ["drop_invalid_header_fields = true", "Optional AWS WAFv2 Managed Rules"],
        },
        {
            "id": "nat",
            "title": "Public Subnets & NAT",
            "subtitle": "Multi-AZ Egress",
            "cloud": "aws",
            "status": "healthy",
            "cidr": "10.20.1.0/24, 10.20.2.0/24",
            "ports": "443 outbound",
            "latency_ms": 9,
            "rules": ["NAT Gateway enabled in prod", "Free S3 VPC Gateway Endpoint active"],
        },
        {
            "id": "compute",
            "title": "Private ASG Fleet",
            "subtitle": f"{active_nodes}/{max_nodes} nodes · ap-south-1a/1b",
            "cloud": cloud if cloud != "all" else "aws",
            "status": "warning" if chaos_state.current_cpu >= 70 else "healthy",
            "cidr": "10.20.10.0/24, 10.20.20.0/24",
            "ports": "8080 from ALB SG only (No SSH 22)",
            "latency_ms": round(24 + chaos_state.current_cpu * 0.4, 1),
            "rules": ["IMDSv2 http_tokens = required", "SSM Session Manager access only"],
        },
        {
            "id": "vault",
            "title": "DB & S3 State Vault",
            "subtitle": "Encrypted + Lockfile",
            "cloud": "all",
            "status": "healthy",
            "cidr": "VPC Endpoint / PrivateLink",
            "ports": "443 HTTPS (TLS 1.2+)",
            "latency_ms": 14,
            "rules": ["AES256 / KMS CMK rotation", "S3 native lockfile (use_lockfile = true)"],
        },
    ]

    return {
        "mode": "demo" if DEMO_MODE else "live-aws",
        "cloud": cloud,
        "env": env,
        "region": AWS_REGION,
        "kpis": {
            "active_nodes": active_nodes,
            "max_nodes": max_nodes,
            "fleet_type": fleet_types[cloud],
            "cpu_percent": round(chaos_state.current_cpu, 1),
            "memory_percent": round(chaos_state.current_memory, 1),
            "daily_burn_usd": daily_burn,
            "projected_monthly_usd": round(daily_burn * 30, 2),
            "burn_delta_pct": -6.4 if env != "prod" else 3.2,
            "devsecops_score": 96,
            "compliance_grade": "A+",
        },
        "telemetry": _telemetry_history(env),
        "topology": topology_nodes,
        "chaos": {
            "active": chaos_state.active,
            "cooldown_sec": chaos_state.cooldown_sec,
            "events": chaos_state.events[:8],
        },
    }


@app.get("/api/finops")
async def get_finops(cloud: CloudFilter = Query("all")) -> Dict[str, Any]:
    spend_series = [
        {"month": "Jul", "aws": 64.2, "gcp": 38.4, "azure": 45.1, "compute": 68, "network": 39, "storage": 23, "monitoring": 17.7},
        {"month": "Aug", "aws": 71.8, "gcp": 41.2, "azure": 49.0, "compute": 76, "network": 41, "storage": 26, "monitoring": 19.0},
        {"month": "Sep", "aws": 68.5, "gcp": 39.8, "azure": 46.2, "compute": 71, "network": 38, "storage": 25, "monitoring": 20.5},
        {"month": "Oct", "aws": 79.4, "gcp": 44.5, "azure": 51.8, "compute": 84, "network": 44, "storage": 27, "monitoring": 20.7},
        {"month": "Nov", "aws": 74.1, "gcp": 42.1, "azure": 48.9, "compute": 78, "network": 41, "storage": 26, "monitoring": 20.1},
        {"month": "Dec", "aws": 85.5, "gcp": 48.6, "azure": 58.2, "compute": 91, "network": 49, "storage": 30, "monitoring": 22.3},
    ]

    free_tier = [
        {"cloud": "AWS", "metric": "EC2 t3.micro Hours", "used": 540, "limit": 750, "unit": "hrs"},
        {"cloud": "AWS", "metric": "S3 Standard Storage", "used": 1.1, "limit": 5.0, "unit": "GB"},
        {"cloud": "AWS", "metric": "EBS gp3 Storage", "used": 20, "limit": 30, "unit": "GB"},
        {"cloud": "GCP", "metric": "e2-micro Compute (US)", "used": 480, "limit": 744, "unit": "hrs"},
        {"cloud": "Azure", "metric": "Blob Storage (LRS)", "used": 1.8, "limit": 5.0, "unit": "GB"},
    ]

    recommendations = [
        {
            "id": "rec-1",
            "cloud": "aws",
            "resource": "nat-gw-dev-ap-south-1a",
            "issue": "NAT Gateway idle in dev environment",
            "action": "Set enable_nat_gateway = false in envs/dev/terraform.tfvars",
            "monthly_savings_usd": 32.40,
            "impact": "High",
        },
        {
            "id": "rec-2",
            "cloud": "aws",
            "resource": "asg-tf-multitier-prod",
            "issue": "On-Demand t3.small fleet runs 24/7 with < 40% avg CPU",
            "action": "Shift baseline to 1-yr Savings Plan or Spot mixed instances",
            "monthly_savings_usd": 19.80,
            "impact": "Medium",
        },
        {
            "id": "rec-3",
            "cloud": "gcp",
            "resource": "cloud-sql-staging-01",
            "issue": "Staging Cloud SQL stays awake overnight",
            "action": "Schedule auto-stop outside business hours (10h/day)",
            "monthly_savings_usd": 14.50,
            "impact": "Medium",
        },
        {
            "id": "rec-4",
            "cloud": "azure",
            "resource": "aks-nodepool-system",
            "issue": "Over-provisioned Standard_B2s system pool",
            "action": "Enable cluster autoscaler scale-down to 1 node off-peak",
            "monthly_savings_usd": 16.20,
            "impact": "Medium",
        },
    ]

    if cloud != "all":
        recommendations = [r for r in recommendations if r["cloud"] == cloud]

    return {
        "cloud": cloud,
        "monthly_budget_usd": 250.0,
        "current_month_usd": 192.30 if cloud == "all" else spend_series[-1][cloud],
        "spend_series": spend_series,
        "free_tier": free_tier,
        "recommendations": recommendations,
    }


@app.get("/api/security/audit")
async def get_security_audit() -> Dict[str, Any]:
    return {
        "score": 96,
        "grade": "A+",
        "remote_state": {
            "backend": "S3 + Native Lockfile (DynamoDB-compatible)",
            "bucket": "cloude-ops-tfstate-ap-south-1",
            "encryption": "AES256 + TLS-Only Bucket Policy",
            "versioning": "Enabled (90-day noncurrent expiry)",
            "last_apply": (datetime.now(timezone.utc) - timedelta(hours=3, minutes=12)).strftime("%Y-%m-%d %H:%M UTC"),
            "drift_status": "CLEAN — 0 drifted resources",
        },
        "findings": [
            {
                "id": "CKV_AWS_150",
                "tool": "Checkov",
                "severity": "LOW",
                "resource": "module.alb.aws_lb.this",
                "status": "WAIVED",
                "summary": "ALB deletion protection disabled for automated dev/lab destroy.sh teardown.",
                "remediation": "Set enable_deletion_protection = true for long-lived prod deployments.",
            },
            {
                "id": "CKV_AWS_260",
                "tool": "Checkov",
                "severity": "MEDIUM",
                "resource": "module.security_groups.alb_http",
                "status": "MITIGATED",
                "summary": "Port 80 open solely for initial HTTP testing and 301 HTTP->HTTPS redirect.",
                "remediation": "Restrict allowed_ingress_cidrs and supply ACM certificate_arn.",
            },
            {
                "id": "CKV_AWS_19",
                "tool": "Checkov",
                "severity": "INFO",
                "resource": "module.s3_assets.aws_s3_bucket.this",
                "status": "PASSED",
                "summary": "SSE-KMS enabled in prod (enable_kms_cmk = true); AES256 in dev.",
                "remediation": "Already enforced via aws_s3_bucket_server_side_encryption_configuration.",
            },
            {
                "id": "terraform_required_providers",
                "tool": "TFLint",
                "severity": "LOW",
                "resource": "modules/*/versions.tf",
                "status": "PASSED",
                "summary": "All 8 child modules pin Terraform >= 1.10.0 and hashicorp/aws ~> 5.80.",
                "remediation": "No action required.",
            },
            {
                "id": "AWS-0104",
                "tool": "Trivy",
                "severity": "INFO",
                "resource": "modules/security-groups/main.tf",
                "status": "PASSED",
                "summary": "Zero SSH port 22 ingress rules detected; SSM Session Manager enforced.",
                "remediation": "No action required.",
            },
        ],
        "network_matrix": [
            {"layer": "Internet -> ALB", "port": "80 / 443", "protocol": "TCP", "source": "0.0.0.0/0", "state": "ALLOWED (Intended)"},
            {"layer": "ALB -> EC2 App", "port": "8080", "protocol": "TCP", "source": "alb-sg ONLY", "state": "RESTRICTED"},
            {"layer": "Internet -> EC2", "port": "22 (SSH)", "protocol": "TCP", "source": "NONE", "state": "BLOCKED"},
            {"layer": "EC2 -> S3 Assets", "port": "443", "protocol": "HTTPS", "source": "S3 Gateway Endpoint", "state": "PRIVATE"},
            {"layer": "EC2 Metadata", "port": "IMDSv2", "protocol": "HTTP", "source": "Hop limit = 1 (tokens required)", "state": "HARDENED"},
        ],
    }


@app.post("/api/chaos/simulate")
async def simulate_chaos(req: ChaosRequest) -> Dict[str, Any]:
    chaos_state.active = True
    chaos_state.target_cloud = req.target_cloud
    chaos_state.cpu_target_percent = req.cpu_target_percent
    chaos_state.ends_at = time.time() + req.duration_sec
    chaos_state.cooldown_sec = 0
    chaos_state._log(
        "ERROR" if req.cpu_target_percent >= 85 else "WARN",
        req.target_cloud.upper(),
        f"Chaos stress injected: target CPU {req.cpu_target_percent}% for {req.duration_sec}s.",
    )
    return {
        "accepted": True,
        "target_cloud": req.target_cloud,
        "cpu_target_percent": req.cpu_target_percent,
        "duration_sec": req.duration_sec,
        "message": f"Injecting {req.cpu_target_percent}% CPU load on {req.target_cloud.upper()} cluster for {req.duration_sec}s.",
    }


@app.get("/api/logs")
async def get_logs() -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    logs = [
        {"ts": (now - timedelta(seconds=2)).isoformat(), "level": "INFO", "source": "alb/ap-south-1", "msg": "GET /health 200 1.8ms target=i-0a91f4c2b83e"},
        {"ts": (now - timedelta(seconds=7)).isoformat(), "level": "INFO", "source": "webapp/asg", "msg": "Telemetry tick pushed to WebSocket subscribers."},
        {"ts": (now - timedelta(seconds=14)).isoformat(), "level": "WARN", "source": "finops/aws", "msg": "NAT Gateway hourly billing active in prod (ap-south-1a)."},
        {"ts": (now - timedelta(seconds=22)).isoformat(), "level": "INFO", "source": "terraform/state", "msg": "S3 native lockfile verified clean — no orphaned locks."},
        {"ts": (now - timedelta(seconds=36)).isoformat(), "level": "INFO", "source": "checkov/ci", "msg": "Policy scan passed: 161 passed, 0 failed."},
        {"ts": (now - timedelta(seconds=51)).isoformat(), "level": "ERROR" if chaos_state.active else "INFO", "source": "cloudwatch/alarm", "msg": f"CPU alarm state={'ALARM' if chaos_state.current_cpu >= 70 else 'OK'} ({chaos_state.current_cpu:.1f}%)."},
        {"ts": (now - timedelta(seconds=68)).isoformat(), "level": "INFO", "source": "gcp/cloud-run", "msg": "Revision cloude-ops-00014 serving 100% traffic."},
        {"ts": (now - timedelta(seconds=85)).isoformat(), "level": "WARN", "source": "azure/aks", "msg": "Nodepool system CPU burst peaked at 64.2% for 25s."},
    ]
    artifacts = [
        {"name": "prod/terraform.tfstate", "cloud": "AWS S3", "size": "42.8 KB", "checksum": "sha256:9f82c1...a4d", "storage_class": "STANDARD (Versioned)", "updated": "3h ago"},
        {"name": "cloude-ops-frontend-v1.0.0.tar.gz", "cloud": "AWS S3", "size": "1.84 MB", "checksum": "sha256:31b0e7...f19", "storage_class": "STANDARD_IA", "updated": "1d ago"},
        {"name": "checkov-sarif-report-latest.json", "cloud": "AWS S3", "size": "128.4 KB", "checksum": "sha256:7d42aa...8e0", "storage_class": "STANDARD", "updated": "3h ago"},
        {"name": "postgres-nightly-backup.sql.gz", "cloud": "GCP GCS", "size": "64.2 MB", "checksum": "sha256:52ac01...9b3", "storage_class": "NEARLINE", "updated": "6h ago"},
        {"name": "aks-helm-values-snapshot.tgz", "cloud": "Azure Blob", "size": "29.1 KB", "checksum": "sha256:e49f12...c21", "storage_class": "HOT", "updated": "12h ago"},
    ]
    return {"logs": logs, "artifacts": artifacts}


@app.websocket("/ws/telemetry")
async def ws_telemetry(ws: WebSocket) -> None:
    await ws.accept()
    try:
        while True:
            payload = chaos_state.tick()
            await ws.send_json(payload)
            await asyncio.sleep(2)
    except WebSocketDisconnect:
        return


# ---------------------------------------------------------------------------
# Serve compiled React 18 SPA (frontend/dist) when bundled on EC2 or locally
# ---------------------------------------------------------------------------
STATIC_DIR = Path(
    os.environ.get(
        "STATIC_DIR",
        str(Path(__file__).resolve().parent / "static"),
    )
)
if not STATIC_DIR.exists():
    alt_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"
    if alt_dist.exists():
        STATIC_DIR = alt_dist

if (STATIC_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(STATIC_DIR / "assets")), name="assets")


@app.get("/", include_in_schema=False)
async def serve_spa_root():
    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return HTMLResponse(
        content=(
            "<html><body style='background:#060913;color:#e2e8f0;font-family:sans-serif;margin:2rem'>"
            "<h1>cloude-ops Multi-Cloud Command Center</h1>"
            "<p>Frontend bundle not found. Run <code>./scripts/build-and-upload.sh</code>.</p>"
            "<p><a style='color:#22d3ee' href='/health'>/health</a> | "
            "<a style='color:#22d3ee' href='/info'>/info</a></p></body></html>"
        ),
        status_code=200,
    )


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_spa_fallback(full_path: str):
    if full_path.startswith(("api/", "ws/", "docs", "openapi.json", "redoc")):
        return HTMLResponse(content="Not Found", status_code=404)
    candidate = STATIC_DIR / full_path
    if candidate.is_file() and STATIC_DIR in candidate.resolve().parents:
        return FileResponse(str(candidate))
    index_file = STATIC_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return HTMLResponse(content="Not Found", status_code=404)
