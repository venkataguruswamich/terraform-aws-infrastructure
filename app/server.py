#!/usr/bin/env python3
"""OmniCloud FinOps — Multi-Cloud Billing & Cost Intelligence web app for AWS ALB/EC2."""

import csv
import io
import json
import os
import socket
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Dict, List, Tuple
from urllib.parse import parse_qs, urlparse

TEMPLATE_PATH = Path(__file__).resolve().parent / "templates" / "index.html"
DEFAULT_FX_USD_TO_INR = 84.50
VALID_PROVIDERS = ("all", "aws", "azure", "gcp")
VALID_CURRENCIES = ("USD", "INR")


def get_fx_rate() -> float:
    raw = os.environ.get("FX_USD_TO_INR", str(DEFAULT_FX_USD_TO_INR))
    try:
        rate = float(raw)
        return rate if rate > 0 else DEFAULT_FX_USD_TO_INR
    except ValueError:
        return DEFAULT_FX_USD_TO_INR


def _convert(amount_usd: float, currency: str, fx_rate: float) -> float:
    value = amount_usd * fx_rate if currency == "INR" else amount_usd
    return round(value, 2)


def _fetch_live_aws_services() -> Tuple[List[Dict], str]:
    """Query AWS Cost Explorer via boto3 when available; fall back cleanly to lab metrics."""
    try:
        import boto3  # type: ignore
    except ImportError:
        return _default_aws_services(), "lab-fallback"

    try:
        ce = boto3.client("ce", region_name=os.environ.get("AWS_REGION", "us-east-1"))
        end_dt = date.today()
        start_dt = end_dt.replace(day=1)
        if start_dt == end_dt:
            start_dt = end_dt - timedelta(days=1)

        resp = ce.get_cost_and_usage(
            TimePeriod={"Start": start_dt.isoformat(), "End": end_dt.isoformat()},
            Granularity="MONTHLY",
            Metrics=["UnblendedCost"],
            GroupBy=[{"Type": "DIMENSION", "Key": "SERVICE"}],
        )
        results = resp.get("ResultsByTime", [])
        if not results:
            return _default_aws_services(), "lab-fallback"

        services = []
        for group in results[0].get("Groups", []):
            name = group["Keys"][0]
            amount = float(group["Metrics"]["UnblendedCost"]["Amount"])
            if amount < 0.01:
                continue
            services.append({
                "provider": "aws",
                "service": name,
                "category": "AWS Service",
                "cost_usd": round(amount, 2),
                "free_tier_pct": 100 if amount > 5 else int(min(99, (amount / 5.0) * 100)),
                "status": "Billed" if amount > 0.5 else "Free Tier",
            })
        if not services:
            return _default_aws_services(), "lab-fallback"
        services.sort(key=lambda item: item["cost_usd"], reverse=True)
        return services, "live-cost-explorer"
    except Exception:
        return _default_aws_services(), "lab-fallback"


def _default_aws_services() -> List[Dict]:
    return [
        {"provider": "aws", "service": "Application Load Balancer", "category": "Networking", "cost_usd": 18.40, "free_tier_pct": 100, "status": "Billed"},
        {"provider": "aws", "service": "EC2 (t3.micro / t3.small)", "category": "Compute", "cost_usd": 8.20, "free_tier_pct": 72, "status": "Watch"},
        {"provider": "aws", "service": "EBS gp3 Storage (20 GB)", "category": "Storage", "cost_usd": 0.00, "free_tier_pct": 67, "status": "Free Tier"},
        {"provider": "aws", "service": "S3 Standard (Assets + State)", "category": "Storage", "cost_usd": 0.12, "free_tier_pct": 18, "status": "Free Tier"},
        {"provider": "aws", "service": "CloudWatch Logs & Alarms", "category": "Observability", "cost_usd": 0.45, "free_tier_pct": 42, "status": "Free Tier"},
    ]


def _load_env_services(env_var: str, defaults: List[Dict]) -> List[Dict]:
    raw = os.environ.get(env_var, "").strip()
    if not raw:
        return defaults
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list) and parsed:
            return parsed
    except json.JSONDecodeError:
        pass
    return defaults


def _default_azure_services() -> List[Dict]:
    return _load_env_services("AZURE_BILLING_JSON", [
        {"provider": "azure", "service": "AKS", "category": "Containers", "cost_usd": 14.60, "free_tier_pct": 100, "status": "Billed"},
        {"provider": "azure", "service": "Blob Storage", "category": "Storage", "cost_usd": 1.35, "free_tier_pct": 34, "status": "Free Tier"},
        {"provider": "azure", "service": "Virtual Network", "category": "Networking", "cost_usd": 3.80, "free_tier_pct": 55, "status": "Watch"},
    ])


def _default_gcp_services() -> List[Dict]:
    return _load_env_services("GCP_BILLING_JSON", [
        {"provider": "gcp", "service": "Cloud Run", "category": "Serverless", "cost_usd": 4.90, "free_tier_pct": 64, "status": "Watch"},
        {"provider": "gcp", "service": "Cloud SQL", "category": "Database", "cost_usd": 11.20, "free_tier_pct": 100, "status": "Billed"},
        {"provider": "gcp", "service": "Cloud Storage", "category": "Storage", "cost_usd": 0.85, "free_tier_pct": 28, "status": "Free Tier"},
    ])


def build_health_payload() -> dict:
    return {"status": "UP", "service": "terraform-web-app"}


def build_info_payload() -> dict:
    return {
        "service": "terraform-web-app",
        "platform": "OmniCloud FinOps",
        "environment": os.environ.get("APP_ENV", "dev"),
        "message": os.environ.get("APP_MESSAGE", "Hello from Terraform AWS Infrastructure"),
        "hostname": socket.gethostname(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def build_multicloud_billing(provider: str = "all", currency: str = "USD") -> dict:
    norm_provider = provider.lower() if provider.lower() in VALID_PROVIDERS else "all"
    norm_currency = currency.upper() if currency.upper() in VALID_CURRENCIES else "USD"
    fx_rate = get_fx_rate()

    aws_raw, aws_source = _fetch_live_aws_services()
    azure_raw = _default_azure_services()
    gcp_raw = _default_gcp_services()

    all_raw = aws_raw + azure_raw + gcp_raw
    filtered_raw = all_raw if norm_provider == "all" else [s for s in all_raw if s["provider"] == norm_provider]

    def sum_usd(items: List[Dict]) -> float:
        return round(sum(float(i["cost_usd"]) for i in items), 2)

    aws_usd = sum_usd(aws_raw)
    azure_usd = sum_usd(azure_raw)
    gcp_usd = sum_usd(gcp_raw)
    all_total_usd = max(0.01, aws_usd + azure_usd + gcp_usd)
    filtered_total_usd = sum_usd(filtered_raw)

    # Generate 10-day stacked daily spend trend anchored to the provider totals
    today = date.today()
    daily_spend = []
    weights = [0.88, 0.92, 0.97, 1.04, 1.11, 0.95, 0.89, 1.06, 1.13, 1.05]
    weight_sum = sum(weights)
    for idx, w in enumerate(weights):
        day_str = (today - timedelta(days=len(weights) - 1 - idx)).isoformat()
        factor = w / weight_sum
        aws_day = aws_usd * factor if norm_provider in ("all", "aws") else 0.0
        az_day = azure_usd * factor if norm_provider in ("all", "azure") else 0.0
        gcp_day = gcp_usd * factor if norm_provider in ("all", "gcp") else 0.0
        daily_spend.append({
            "date": day_str,
            "aws": _convert(aws_day, norm_currency, fx_rate),
            "azure": _convert(az_day, norm_currency, fx_rate),
            "gcp": _convert(gcp_day, norm_currency, fx_rate),
        })

    services = [
        {
            "provider": item["provider"],
            "service": item["service"],
            "category": item["category"],
            "cost": _convert(float(item["cost_usd"]), norm_currency, fx_rate),
            "cost_usd": round(float(item["cost_usd"]), 2),
            "free_tier_pct": item["free_tier_pct"],
            "status": item["status"],
        }
        for item in filtered_raw
    ]

    credits_saved_usd = 16.50
    forecast_usd = filtered_total_usd * 1.18
    alerts = [
        {
            "severity": "medium",
            "message": "AWS NAT Gateway disabled in dev saves ~$32/mo. Right-size idle ALB/AKS endpoints or consolidate low-traffic workloads onto Cloud Run to cut cross-cloud waste.",
            "estimated_savings": _convert(14.20, norm_currency, fx_rate),
        }
    ]

    return {
        "platform": "OmniCloud FinOps",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "provider_filter": norm_provider,
        "currency": norm_currency,
        "fx_usd_to_inr": fx_rate,
        "aws_data_source": aws_source,
        "summary": {
            "total_spend": _convert(filtered_total_usd, norm_currency, fx_rate),
            "forecast_spend": _convert(forecast_usd, norm_currency, fx_rate),
            "credits_saved": _convert(credits_saved_usd, norm_currency, fx_rate),
            "providers": {
                "aws": {
                    "spend": _convert(aws_usd, norm_currency, fx_rate),
                    "share_pct": round((aws_usd / all_total_usd) * 100, 1),
                },
                "azure": {
                    "spend": _convert(azure_usd, norm_currency, fx_rate),
                    "share_pct": round((azure_usd / all_total_usd) * 100, 1),
                },
                "gcp": {
                    "spend": _convert(gcp_usd, norm_currency, fx_rate),
                    "share_pct": round((gcp_usd / all_total_usd) * 100, 1),
                },
            },
        },
        "daily_spend": daily_spend,
        "services": services,
        "alerts": alerts,
    }


def build_multicloud_csv(provider: str = "all", currency: str = "USD") -> str:
    data = build_multicloud_billing(provider=provider, currency=currency)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Provider", "Service", "Category", f"Cost ({data['currency']})", "Free Tier Usage (%)", "Status"])
    for svc in data["services"]:
        writer.writerow([
            svc["provider"].upper(),
            svc["service"],
            svc["category"],
            f"{svc['cost']:.2f}",
            svc["free_tier_pct"],
            svc["status"],
        ])
    return buf.getvalue()


def render_dashboard_html() -> str:
    env = os.environ.get("APP_ENV", "dev")
    host = socket.gethostname()
    if TEMPLATE_PATH.exists():
        html = TEMPLATE_PATH.read_text(encoding="utf-8")
        return html.replace("{{APP_ENV}}", env).replace("{{HOSTNAME}}", host)
    return (
        "<!DOCTYPE html><html><body>"
        "<h1>OmniCloud FinOps — Terraform Multi-Tier AWS Web Application</h1>"
        f"<p>Environment: {env} | Host: {host}</p>"
        "</body></html>"
    )


class AppHandler(BaseHTTPRequestHandler):
    def _send_bytes(self, status_code: int, body: bytes, content_type: str, extra_headers: Dict[str, str] | None = None) -> None:
        self.send_response(status_code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status_code: int, payload: dict) -> None:
        self._send_bytes(status_code, json.dumps(payload, indent=2).encode("utf-8"), "application/json; charset=utf-8")

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        provider = params.get("provider", ["all"])[0]
        currency = params.get("currency", ["USD"])[0]

        if parsed.path == "/health":
            self._send_json(200, build_health_payload())
        elif parsed.path == "/info":
            self._send_json(200, build_info_payload())
        elif parsed.path == "/api/v1/multicloud/billing":
            self._send_json(200, build_multicloud_billing(provider=provider, currency=currency))
        elif parsed.path == "/api/v1/multicloud/export.csv":
            csv_body = build_multicloud_csv(provider=provider, currency=currency).encode("utf-8")
            self._send_bytes(
                200,
                csv_body,
                "text/csv; charset=utf-8",
                {"Content-Disposition": 'attachment; filename="omnicloud-finops-billing.csv"'},
            )
        elif parsed.path == "/":
            self._send_bytes(200, render_dashboard_html().encode("utf-8"), "text/html; charset=utf-8")
        else:
            self._send_json(404, {"error": "Not Found", "path": parsed.path})

    def log_message(self, format: str, *args) -> None:
        print(f"[{datetime.now(timezone.utc).isoformat()}] {self.address_string()} - {format % args}", flush=True)


def run() -> None:
    port = int(os.environ.get("APP_PORT", "8080"))
    server = HTTPServer(("0.0.0.0", port), AppHandler)
    print(f"Serving OmniCloud FinOps (terraform-web-app) on port {port}...", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
