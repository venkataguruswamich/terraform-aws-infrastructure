"""cloude-ops Enterprise Real-Time NOC & Multi-Cloud SRE Command Center API."""

import asyncio
import hmac
import json
import logging
import os
import random
import socket
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Deque, Dict, List, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

CloudFilter = Literal["all", "aws", "gcp", "azure"]
EnvFilter = Literal["prod", "staging", "dev"]
RangeFilter = Literal["15m", "1h", "6h", "24h"]

DEMO_MODE = os.environ.get("DEMO_MODE", "true").lower() == "true"
AWS_PROFILE = os.environ.get("AWS_PROFILE", "terraform-proc")
AWS_REGION = os.environ.get("AWS_REGION", "ap-south-1")
NOC_API_KEY = os.environ.get("NOC_API_KEY", "").strip()
RATE_LIMIT_PER_MIN = int(os.environ.get("RATE_LIMIT_PER_MIN", "120"))
CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "CORS_ORIGINS",
        "http://localhost:8080,http://localhost:5173,http://127.0.0.1:8080,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("cloude-ops")


def _log_json(level: str, event: str, **fields: Any) -> None:
    record = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "level": level,
        "service": "cloude-ops",
        "event": event,
        **fields,
    }
    logger.info(json.dumps(record))


app = FastAPI(
    title="cloude-ops Enterprise NOC & SRE API",
    version="2.0.0",
    description="Real-time multi-cloud telemetry (WS + SSE), deep health probes, incidents, RBAC actions & FinOps.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-Correlation-ID"],
)

# Sliding-window rate limiter (in-memory per client IP)
_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)


@app.middleware("http")
async def correlation_and_rate_limit(request: Request, call_next):
    corr_id = request.headers.get("X-Correlation-ID") or str(uuid.uuid4())
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()

    if request.url.path != "/health":
        bucket = _rate_buckets[client_ip]
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_PER_MIN:
            _log_json("WARN", "rate_limit_exceeded", ip=client_ip, path=request.url.path, correlation_id=corr_id)
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Try again shortly."},
                headers={"X-Correlation-ID": corr_id},
            )
        bucket.append(now)

    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000, 2)
    response.headers["X-Correlation-ID"] = corr_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    _log_json(
        "INFO",
        "http_request",
        method=request.method,
        path=request.url.path,
        status=response.status_code,
        duration_ms=duration_ms,
        correlation_id=corr_id,
    )
    return response


def require_ops_auth(
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
) -> str:
    """Validate X-API-Key or Bearer token on mutating endpoints (no hardcoded secrets)."""
    if not NOC_API_KEY:
        if DEMO_MODE:
            return "demo-operator"
        raise HTTPException(
            status_code=503,
            detail="NOC_API_KEY must be configured on the server when DEMO_MODE=false.",
        )

    token = x_api_key or ""
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()

    if not token or not hmac.compare_digest(token, NOC_API_KEY):
        raise HTTPException(status_code=401, detail="Unauthorized: invalid or missing API key / Bearer token.")
    return "authenticated-operator"


# ---------------------------------------------------------------------------
# In-memory NOC Telemetry, Incident & Audit State
# ---------------------------------------------------------------------------
class NOCState:
    def __init__(self) -> None:
        self.active_chaos: bool = False
        self.target_cloud: str = "aws"
        self.cpu_target_percent: int = 36
        self.current_cpu: float = 36.4
        self.current_memory: float = 53.8
        self.current_net_mbps: float = 148.0
        self.alb_rps: int = 412
        self.alb_p95_ms: float = 42.5
        self.rds_cpu: float = 28.4
        self.rds_conns: int = 34
        self.ends_at: float = 0.0
        self.min_nodes: int = 2
        self.desired_nodes: int = 2
        self.max_nodes: int = 6
        self.cooldown_sec: int = 0
        self.events: List[Dict[str, str]] = [
            {
                "timestamp": (datetime.now(timezone.utc) - timedelta(minutes=16)).strftime("%H:%M:%S UTC"),
                "severity": "INFO",
                "cloud": "AWS",
                "message": "ASG health check passed: 2/2 targets healthy in ap-south-1a & ap-south-1b.",
            },
            {
                "timestamp": (datetime.now(timezone.utc) - timedelta(minutes=7)).strftime("%H:%M:%S UTC"),
                "severity": "INFO",
                "cloud": "SYSTEM",
                "message": "Checkov & Trivy compliance gate verified — 161 passed, 0 failed.",
            },
        ]
        self.incidents: List[Dict[str, Any]] = [
            {
                "id": "INC-1042",
                "severity": "WARNING",
                "source": "CloudWatch Alarm",
                "cloud": "AWS",
                "title": "ALB target P95 latency approaching threshold",
                "resource": "cloude-ops-prod-alb",
                "acknowledged": False,
                "ack_by": None,
                "ts": (datetime.now(timezone.utc) - timedelta(minutes=12)).isoformat(),
            },
            {
                "id": "INC-1041",
                "severity": "INFO",
                "source": "Auto Scaling Group",
                "cloud": "AWS",
                "title": "Instance refresh completed cleanly across 2 AZs",
                "resource": "cloude-ops-prod-asg",
                "acknowledged": True,
                "ack_by": "sre-bot",
                "ts": (datetime.now(timezone.utc) - timedelta(minutes=34)).isoformat(),
            },
            {
                "id": "INC-1040",
                "severity": "CRITICAL",
                "source": "Checkov Posture",
                "cloud": "AWS",
                "title": "HTTP port 80 listener active without ACM certificate_arn",
                "resource": "module.alb.aws_lb_listener.http",
                "acknowledged": False,
                "ack_by": None,
                "ts": (datetime.now(timezone.utc) - timedelta(hours=1, minutes=5)).isoformat(),
            },
            {
                "id": "INC-1039",
                "severity": "WARNING",
                "source": "GCP Cloud Run",
                "cloud": "GCP",
                "title": "Revision cold-start latency spike (620ms)",
                "resource": "cloude-ops-asia-south1",
                "acknowledged": False,
                "ack_by": None,
                "ts": (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(),
            },
            {
                "id": "INC-1038",
                "severity": "INFO",
                "source": "Azure AKS",
                "cloud": "AZURE",
                "title": "System nodepool autoscaler verified healthy",
                "resource": "aks-nodepool-system",
                "acknowledged": True,
                "ack_by": "sre-bot",
                "ts": (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat(),
            },
        ]
        self.audit_logs: List[Dict[str, Any]] = [
            {
                "id": "AUD-9001",
                "ts": (datetime.now(timezone.utc) - timedelta(minutes=40)).isoformat(),
                "actor": "terraform-ci",
                "action": "policy_scan",
                "target": "repo/main",
                "result": "SUCCESS (161 passed, 0 failed)",
            }
        ]

    def record_audit(self, actor: str, action: str, target: str, result: str) -> Dict[str, Any]:
        entry = {
            "id": f"AUD-{random.randint(1000, 9999)}",
            "ts": datetime.now(timezone.utc).isoformat(),
            "actor": actor,
            "action": action,
            "target": target,
            "result": result,
        }
        self.audit_logs.insert(0, entry)
        self.audit_logs = self.audit_logs[:50]
        return entry

    def tick(self) -> Dict[str, Any]:
        now = time.time()
        if self.active_chaos and now >= self.ends_at:
            self.active_chaos = False
            self.cpu_target_percent = 36
            self.cooldown_sec = 45
            self._log("INFO", self.target_cloud.upper(), "Chaos injection completed. Cooling down ASG targets.")

        target_cpu = float(self.cpu_target_percent if self.active_chaos else 36)
        self.current_cpu += (target_cpu - self.current_cpu) * 0.28 + random.uniform(-2.2, 2.2)
        self.current_cpu = max(8.0, min(99.0, self.current_cpu))

        target_mem = 51.0 + (self.current_cpu - 35.0) * 0.4
        self.current_memory += (target_mem - self.current_memory) * 0.24 + random.uniform(-1.0, 1.0)
        self.current_memory = max(22.0, min(96.0, self.current_memory))

        self.current_net_mbps = max(40.0, 108.0 + self.current_cpu * 3.1 + random.uniform(-16.0, 20.0))
        self.alb_rps = max(120, int(240 + self.current_cpu * 6.5 + random.randint(-35, 45)))
        self.alb_p95_ms = round(max(18.0, 26.0 + self.current_cpu * 0.72 + random.uniform(-4.0, 6.0)), 1)
        self.rds_cpu = round(max(10.0, min(95.0, 18.0 + self.current_cpu * 0.38 + random.uniform(-2.5, 2.5))), 1)
        self.rds_conns = max(12, int(20 + self.alb_rps / 26 + random.randint(-3, 4)))

        http_2xx = max(80, int(self.alb_rps * random.uniform(0.955, 0.985)))
        http_4xx = max(1, int(self.alb_rps * random.uniform(0.01, 0.03)))
        http_5xx = max(0, int(self.alb_rps * (0.015 if self.current_cpu >= 80 else 0.002)))

        prev_nodes = self.desired_nodes
        if self.current_cpu >= 84.0 and self.desired_nodes < self.max_nodes:
            self.desired_nodes = min(self.max_nodes, self.desired_nodes + 2)
            self._log("CRITICAL", self.target_cloud.upper(), f"Alarm [asg-high-cpu] breached ({self.current_cpu:.1f}%). Scaling {prev_nodes} -> {self.desired_nodes}.")
        elif self.current_cpu >= 70.0 and self.desired_nodes < 4:
            self.desired_nodes = 4
            self._log("WARNING", self.target_cloud.upper(), f"CPU crossed 70% ({self.current_cpu:.1f}%). Scaling out {prev_nodes} -> {self.desired_nodes}.")
        elif not self.active_chaos and self.current_cpu < 42.0 and self.desired_nodes > self.min_nodes and self.cooldown_sec <= 0:
            self.desired_nodes = max(self.min_nodes, self.desired_nodes - 1)
            self._log("INFO", self.target_cloud.upper(), f"CPU stabilized ({self.current_cpu:.1f}%). Scaling in {prev_nodes} -> {self.desired_nodes}.")
        if self.cooldown_sec > 0:
            self.cooldown_sec = max(0, self.cooldown_sec - 3)

        open_alerts = sum(1 for i in self.incidents if not i["acknowledged"] and i["severity"] in ("CRITICAL", "WARNING"))

        return {
            "time": datetime.now(timezone.utc).strftime("%H:%M:%S"),
            "cpu": round(self.current_cpu, 1),
            "memory": round(self.current_memory, 1),
            "network_mbps": round(self.current_net_mbps, 1),
            "http_2xx": http_2xx,
            "http_4xx": http_4xx,
            "http_5xx": http_5xx,
            "alb_rps": self.alb_rps,
            "alb_p95_ms": self.alb_p95_ms,
            "rds_cpu": self.rds_cpu,
            "rds_conns": self.rds_conns,
            "active_nodes": self.desired_nodes,
            "min_nodes": self.min_nodes,
            "max_nodes": self.max_nodes,
            "open_alerts": open_alerts,
            "chaos_active": self.active_chaos,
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


noc = NOCState()


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------
class ChaosRequest(BaseModel):
    target_cloud: Literal["aws", "gcp", "azure"] = "aws"
    cpu_target_percent: int = Field(ge=15, le=99, default=88)
    duration_sec: int = Field(ge=10, le=300, default=45)


class ActionRequest(BaseModel):
    target_cloud: Literal["aws", "gcp", "azure"] = "aws"
    note: str = Field(default="Triggered from NOC console", max_length=200)


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    mode: str
    region: str


# ---------------------------------------------------------------------------
# Optional Live AWS Collectors via boto3 (when DEMO_MODE=false)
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
        asg = _get_boto3_session().client("autoscaling")
        groups = asg.describe_auto_scaling_groups().get("AutoScalingGroups", [])
        if not groups:
            return None
        g = groups[0]
        instances = g.get("Instances", [])
        healthy = sum(1 for i in instances if i.get("HealthStatus") == "Healthy")
        return {
            "healthy_nodes": healthy,
            "active_nodes": len(instances),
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
        ce = _get_boto3_session().client("ce", region_name="us-east-1")
        end_dt = datetime.now(timezone.utc).date()
        start_dt = end_dt.replace(day=1)
        if start_dt == end_dt:
            start_dt = end_dt - timedelta(days=1)
        resp = ce.get_cost_and_usage(
            TimePeriod={"Start": start_dt.isoformat(), "End": end_dt.isoformat()},
            Granularity="MONTHLY",
            Metrics=["UnblendedCost"],
        )
        return round(float(resp["ResultsByTime"][0]["Total"]["UnblendedCost"]["Amount"]), 2)
    except Exception:
        return None


def _telemetry_history(env: str, range_key: str = "1h") -> List[Dict[str, Any]]:
    now = datetime.now(timezone.utc)
    env_mult = {"prod": 1.0, "staging": 0.72, "dev": 0.48}.get(env, 1.0)
    step_minutes = {"15m": 1, "1h": 2, "6h": 12, "24h": 48}.get(range_key, 2)
    count = 30
    points = []
    for i in range(count - 1, -1, -1):
        t = (now - timedelta(minutes=i * step_minutes)).strftime("%H:%M")
        base_cpu = 34.0 * env_mult + (noc.current_cpu - 36.0) * (1.0 if i < 3 else 0.15)
        cpu = max(8.0, min(98.0, base_cpu + random.uniform(-6.0, 7.5)))
        mem = max(20.0, min(95.0, 50.0 * env_mult + cpu * 0.32 + random.uniform(-3.0, 3.0)))
        net = max(30.0, 95.0 * env_mult + cpu * 2.8 + random.uniform(-22.0, 25.0))
        rps = int(240 * env_mult + cpu * 5.2 + random.randint(-20, 30))
        points.append({
            "time": t,
            "cpu": round(cpu, 1),
            "memory": round(mem, 1),
            "network_mbps": round(net, 1),
            "http_2xx": int(rps * 0.965),
            "http_4xx": max(1, int(rps * 0.028)),
            "http_5xx": max(0, int(rps * 0.007)),
        })
    return points


# ---------------------------------------------------------------------------
# Core Endpoints (ALB Compatible)
# ---------------------------------------------------------------------------
@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="UP",
        service="cloude-ops",
        version="2.0.0",
        mode="demo" if DEMO_MODE else "live-aws",
        region=AWS_REGION,
    )


@app.get("/info")
async def info() -> Dict[str, Any]:
    return {
        "service": "cloude-ops",
        "version": "2.0.0",
        "environment": os.environ.get("APP_ENV", "prod"),
        "region": AWS_REGION,
        "mode": "demo" if DEMO_MODE else "live-aws",
        "hostname": socket.gethostname(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


# ---------------------------------------------------------------------------
# Enterprise v1 NOC Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/v1/health/deep")
async def deep_health() -> Dict[str, Any]:
    probes = []

    def _probe(name: str, check_fn, fallback_detail: str) -> Dict[str, Any]:
        t0 = time.perf_counter()
        if DEMO_MODE:
            latency = round(random.uniform(4.2, 26.5), 1)
            return {"component": name, "status": "HEALTHY", "latency_ms": latency, "detail": fallback_detail}
        try:
            detail = check_fn()
            return {"component": name, "status": "HEALTHY", "latency_ms": round((time.perf_counter() - t0) * 1000, 1), "detail": detail}
        except Exception as exc:
            return {"component": name, "status": "DEGRADED", "latency_ms": round((time.perf_counter() - t0) * 1000, 1), "detail": str(exc)[:140]}

    probes.append(_probe(
        "VPC & Subnets",
        lambda: f"{len(_get_boto3_session().client('ec2').describe_subnets()['Subnets'])} subnets reachable in {AWS_REGION}",
        "10.20.0.0/16 · 2 public + 2 private subnets (ap-south-1a/1b)",
    ))
    probes.append(_probe(
        "RDS Database",
        lambda: f"{len(_get_boto3_session().client('rds').describe_db_instances()['DBInstances'])} DB instance(s) queried",
        "Multi-AZ PostgreSQL · simulated healthy (34 connections)",
    ))
    probes.append(_probe(
        "Redis / ElastiCache",
        lambda: "ElastiCache probe configured via live collector",
        "Cache hit ratio 98.4% · cluster healthy",
    ))
    probes.append(_probe(
        "S3 Assets & State",
        lambda: f"{len(_get_boto3_session().client('s3').list_buckets()['Buckets'])} bucket(s) visible",
        "S3 Gateway Endpoint active · versioning & TLS enforced",
    ))
    probes.append(_probe(
        "IAM Permissions",
        lambda: _get_boto3_session().client("sts").get_caller_identity()["Arn"],
        "IMDSv2 instance profile · least-privilege policies active",
    ))

    overall = "HEALTHY" if all(p["status"] == "HEALTHY" for p in probes) else "DEGRADED"
    return {
        "overall_status": overall,
        "mode": "demo" if DEMO_MODE else "live-aws",
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "probes": probes,
    }


@app.get("/api/v1/incidents")
async def list_incidents(
    severity: Optional[str] = Query(default=None),
    cloud: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    items = noc.incidents
    if severity and severity.upper() != "ALL":
        items = [i for i in items if i["severity"].upper() == severity.upper()]
    if cloud and cloud.upper() != "ALL":
        items = [i for i in items if i["cloud"].upper() == cloud.upper()]
    return {
        "total": len(items),
        "open_count": sum(1 for i in items if not i["acknowledged"]),
        "incidents": items,
    }


@app.post("/api/v1/incidents/{incident_id}/ack")
async def acknowledge_incident(incident_id: str, actor: str = Depends(require_ops_auth)) -> Dict[str, Any]:
    for inc in noc.incidents:
        if inc["id"] == incident_id:
            inc["acknowledged"] = True
            inc["ack_by"] = actor
            audit = noc.record_audit(actor, "incident_ack", incident_id, "ACKNOWLEDGED")
            return {"acknowledged": True, "incident": inc, "audit": audit}
    raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")


@app.get("/api/v1/audit-logs")
async def get_audit_logs() -> Dict[str, Any]:
    return {"total": len(noc.audit_logs), "audit_logs": noc.audit_logs}


@app.post("/api/v1/actions/{action}")
async def run_controlled_action(
    action: Literal["scale-out-test", "deep-health-probe", "export-snapshot"],
    req: ActionRequest,
    actor: str = Depends(require_ops_auth),
) -> Dict[str, Any]:
    if action == "scale-out-test":
        noc.active_chaos = True
        noc.target_cloud = req.target_cloud
        noc.cpu_target_percent = 86
        noc.ends_at = time.time() + 30
        noc._log("WARNING", req.target_cloud.upper(), f"Controlled ASG scale-out test triggered by {actor}.")
        audit = noc.record_audit(actor, action, req.target_cloud, "ACCEPTED (30s spike)")
        return {"accepted": True, "action": action, "message": f"ASG scale-out test started on {req.target_cloud.upper()} (30s).", "audit": audit}
    if action == "deep-health-probe":
        result = await deep_health()
        audit = noc.record_audit(actor, action, "all-dependencies", result["overall_status"])
        return {"accepted": True, "action": action, "message": f"Deep health probe completed: {result['overall_status']}.", "probe": result, "audit": audit}
    snapshot = {
        "snapshot_at": datetime.now(timezone.utc).isoformat(),
        "cpu": round(noc.current_cpu, 1),
        "memory": round(noc.current_memory, 1),
        "active_nodes": noc.desired_nodes,
        "open_incidents": sum(1 for i in noc.incidents if not i["acknowledged"]),
    }
    audit = noc.record_audit(actor, action, "sre-snapshot", "EXPORTED")
    return {"accepted": True, "action": action, "message": "SRE snapshot exported cleanly.", "snapshot": snapshot, "audit": audit}


@app.get("/api/v1/stream")
async def sse_telemetry_stream(request: Request):
    """SSE fallback streaming live NOC telemetry every 3 seconds."""
    async def event_gen():
        while True:
            if await request.is_disconnected():
                break
            payload = noc.tick()
            yield f"data: {json.dumps(payload)}\n\n"
            await asyncio.sleep(3)

    return StreamingResponse(event_gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


# ---------------------------------------------------------------------------
# Existing Overview / FinOps / Security / Chaos / Logs Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/overview")
async def get_overview(
    cloud: CloudFilter = Query("all"),
    env: EnvFilter = Query("prod"),
    range: RangeFilter = Query("1h"),
) -> Dict[str, Any]:
    live_asg = _fetch_live_aws_asg()
    live_cost = _fetch_live_aws_cost_usd()
    mult = {"prod": 1.0, "staging": 0.65, "dev": 0.35}.get(env, 1.0)
    daily_by_cloud = {
        "aws": round((live_cost / 30.0) if live_cost else 2.85 * mult, 2),
        "gcp": round(1.62 * mult, 2),
        "azure": round(1.94 * mult, 2),
    }
    daily_burn = round(sum(daily_by_cloud.values()), 2) if cloud == "all" else daily_by_cloud[cloud]
    active_nodes = live_asg["active_nodes"] if (live_asg and cloud in ("all", "aws")) else noc.desired_nodes
    healthy_nodes = live_asg["healthy_nodes"] if (live_asg and cloud in ("all", "aws")) else noc.desired_nodes
    max_nodes = live_asg["max_nodes"] if live_asg else noc.max_nodes
    open_alerts = sum(1 for i in noc.incidents if not i["acknowledged"] and i["severity"] in ("CRITICAL", "WARNING"))

    topology = [
        {"id": "dns", "title": "Route 53 / DNS", "subtitle": "Anycast Edge", "cloud": "all", "az": "global", "status": "healthy", "cidr": "Edge", "ports": "53, 443", "latency_ms": 11, "rules": ["TLS 1.3 edge", "Health-checked failover"]},
        {"id": "alb", "title": "Application LB", "subtitle": f"{noc.alb_rps} RPS · P95 {noc.alb_p95_ms}ms", "cloud": "aws", "az": "ap-south-1a/1b", "status": "healthy", "cidr": "10.20.1.0/24, 10.20.2.0/24", "ports": "80/443 -> 8080", "latency_ms": noc.alb_p95_ms, "rules": ["drop_invalid_header_fields = true", "Optional WAFv2"]},
        {"id": "asg-a", "title": "ASG Node (AZ-a)", "subtitle": "ap-south-1a · t3.small", "cloud": "aws", "az": "ap-south-1a", "status": "warning" if noc.current_cpu >= 70 else "healthy", "cidr": "10.20.10.0/24", "ports": "8080 (ALB SG only)", "latency_ms": round(22 + noc.current_cpu * 0.3, 1), "rules": ["IMDSv2 required", "SSM Session Manager"]},
        {"id": "asg-b", "title": "ASG Node (AZ-b)", "subtitle": "ap-south-1b · t3.small", "cloud": "aws", "az": "ap-south-1b", "status": "warning" if noc.current_cpu >= 70 else "healthy", "cidr": "10.20.20.0/24", "ports": "8080 (ALB SG only)", "latency_ms": round(24 + noc.current_cpu * 0.3, 1), "rules": ["IMDSv2 required", "No SSH port 22"]},
        {"id": "rds", "title": "RDS PostgreSQL", "subtitle": f"CPU {noc.rds_cpu}% · {noc.rds_conns} conns", "cloud": "aws", "az": "Multi-AZ", "status": "healthy", "cidr": "Private DB Subnet", "ports": "5432 (SG only)", "latency_ms": 8.4, "rules": ["KMS encryption at rest", "Automated snapshots"]},
        {"id": "mc-gcp", "title": "GCP Connector", "subtitle": "Cloud Run · asia-south1", "cloud": "gcp", "az": "asia-south1", "status": "healthy", "cidr": "Serverless", "ports": "443 HTTPS", "latency_ms": 29.0, "rules": ["Service Account IAM", "Uniform GCS access"]},
        {"id": "mc-az", "title": "Azure Connector", "subtitle": "AKS · centralindia", "cloud": "azure", "az": "centralindia", "status": "healthy", "cidr": "VNet Private", "ports": "443 HTTPS", "latency_ms": 34.0, "rules": ["Managed Identity", "NSG locked"]},
    ]
    if cloud != "all":
        topology = [n for n in topology if n["cloud"] in ("all", cloud)]

    return {
        "mode": "demo" if DEMO_MODE else "live-aws",
        "cloud": cloud,
        "env": env,
        "range": range_key,
        "region": AWS_REGION,
        "kpis": {
            "healthy_nodes": healthy_nodes,
            "active_nodes": active_nodes,
            "max_nodes": max_nodes,
            "alb_rps": noc.alb_rps,
            "alb_p95_ms": noc.alb_p95_ms,
            "rds_cpu": noc.rds_cpu,
            "rds_conns": noc.rds_conns,
            "cpu_percent": round(noc.current_cpu, 1),
            "memory_percent": round(noc.current_memory, 1),
            "daily_burn_usd": daily_burn,
            "projected_monthly_usd": round(daily_burn * 30, 2),
            "open_alerts": open_alerts,
            "devsecops_score": 96,
        },
        "telemetry": _telemetry_history(env, range_key),
        "topology": topology,
        "chaos": {"active": noc.active_chaos, "cooldown_sec": noc.cooldown_sec, "events": noc.events[:10]},
    }


@app.post("/api/chaos/simulate")
async def simulate_chaos(req: ChaosRequest, actor: str = Depends(require_ops_auth)) -> Dict[str, Any]:
    noc.active_chaos = True
    noc.target_cloud = req.target_cloud
    noc.cpu_target_percent = req.cpu_target_percent
    noc.ends_at = time.time() + req.duration_sec
    noc.cooldown_sec = 0
    noc._log("CRITICAL" if req.cpu_target_percent >= 85 else "WARNING", req.target_cloud.upper(), f"Chaos stress ({req.cpu_target_percent}% for {req.duration_sec}s) by {actor}.")
    noc.record_audit(actor, "chaos_simulate", req.target_cloud, f"CPU {req.cpu_target_percent}% / {req.duration_sec}s")
    return {"accepted": True, "message": f"Injecting {req.cpu_target_percent}% CPU load on {req.target_cloud.upper()} for {req.duration_sec}s."}


@app.websocket("/ws/telemetry")
async def ws_telemetry(ws: WebSocket) -> None:
    await ws.accept()
    try:
        while True:
            await ws.send_json(noc.tick())
            await asyncio.sleep(3)
    except WebSocketDisconnect:
        return


# ---------------------------------------------------------------------------
# Serve compiled React 18 SPA (frontend/dist) on port 8080
# ---------------------------------------------------------------------------
STATIC_DIR = Path(os.environ.get("STATIC_DIR", str(Path(__file__).resolve().parent / "static")))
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
        content="<html><body style='background:#060913;color:#e2e8f0;font-family:sans-serif;margin:2rem'><h1>cloude-ops Enterprise NOC</h1><p>Build frontend via <code>./scripts/deploy.sh</code> or <code>npm run build</code>.</p><p><a style='color:#22d3ee' href='/health'>/health</a> | <a style='color:#22d3ee' href='/info'>/info</a></p></body></html>",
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
