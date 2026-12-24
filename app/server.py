#!/usr/bin/env python3
"""Lightweight multi-tier web application deployed onto EC2 behind the AWS ALB."""

import json
import os
import socket
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer


def build_info_payload() -> dict:
    return {
        "service": "terraform-web-app",
        "environment": os.environ.get("APP_ENV", "dev"),
        "message": os.environ.get("APP_MESSAGE", "Hello from Terraform AWS Infrastructure"),
        "hostname": socket.gethostname(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def build_health_payload() -> dict:
    return {"status": "UP", "service": "terraform-web-app"}


class AppHandler(BaseHTTPRequestHandler):
    def _send_json(self, status_code: int, payload: dict) -> None:
        body = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/health":
            self._send_json(200, build_health_payload())
        elif self.path == "/info":
            self._send_json(200, build_info_payload())
        elif self.path == "/":
            info = build_info_payload()
            html = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Terraform Multi-Tier Web App</title></head>
<body style="font-family: system-ui, sans-serif; margin: 2rem;">
  <h1>Terraform Multi-Tier AWS Web Application</h1>
  <p><strong>Environment:</strong> {info['environment']}</p>
  <p><strong>Message:</strong> {info['message']}</p>
  <p><strong>Host:</strong> {info['hostname']}</p>
  <p><strong>Timestamp (UTC):</strong> {info['timestamp']}</p>
  <p>Endpoints: <a href="/health">/health</a> | <a href="/info">/info</a></p>
</body>
</html>""".encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(html)
        else:
            self._send_json(404, {"error": "Not Found", "path": self.path})

    def log_message(self, format: str, *args) -> None:
        print(f"[{datetime.now(timezone.utc).isoformat()}] {self.address_string()} - {format % args}", flush=True)


def run() -> None:
    port = int(os.environ.get("APP_PORT", "8080"))
    server = HTTPServer(("0.0.0.0", port), AppHandler)
    print(f"Serving terraform-web-app on port {port}...", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
