"""Unit & contract tests for cloude-ops v2.0 Enterprise NOC FastAPI backend."""

import ast
import importlib.util
import unittest
from pathlib import Path

MAIN_PY = Path(__file__).resolve().parent / "main.py"
REQ_TXT = Path(__file__).resolve().parent / "requirements.txt"


class TestCloudeOpsNOCBackend(unittest.TestCase):
    def test_main_syntax_valid(self) -> None:
        source = MAIN_PY.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(MAIN_PY))
        self.assertIsNotNone(tree)

    def test_required_noc_endpoints_declared(self) -> None:
        source = MAIN_PY.read_text(encoding="utf-8")
        required = [
            '@app.get("/health"',
            '@app.get("/info"',
            '@app.get("/api/v1/health/deep"',
            '@app.get("/api/v1/incidents"',
            '@app.post("/api/v1/incidents/{incident_id}/ack"',
            '@app.get("/api/v1/audit-logs"',
            '@app.post("/api/v1/actions/{action}"',
            '@app.get("/api/v1/stream"',
            '@app.get("/api/overview"',
            '@app.post("/api/chaos/simulate"',
            '@app.websocket("/ws/telemetry"',
        ]
        for marker in required:
            self.assertIn(marker, source, f"Missing endpoint declaration: {marker}")

    def test_security_guards_present(self) -> None:
        source = MAIN_PY.read_text(encoding="utf-8")
        self.assertIn("X-Correlation-ID", source)
        self.assertIn("hmac.compare_digest", source)
        self.assertIn("RATE_LIMIT_PER_MIN", source)
        self.assertIn("allow_credentials=False", source)

    def test_requirements_include_fastapi_and_boto3(self) -> None:
        reqs = REQ_TXT.read_text(encoding="utf-8").lower()
        for pkg in ("fastapi", "uvicorn", "boto3", "pydantic", "websockets"):
            self.assertIn(pkg, reqs)

    def test_fastapi_live_endpoints_if_installed(self) -> None:
        if importlib.util.find_spec("fastapi") is None or importlib.util.find_spec("httpx") is None:
            self.skipTest("fastapi/httpx not installed in base python env; AST contract checks passed")
        from fastapi.testclient import TestClient  # type: ignore
        import main  # type: ignore

        client = TestClient(main.app)
        h = client.get("/health")
        self.assertEqual(h.status_code, 200)
        self.assertEqual(h.json()["status"], "UP")
        self.assertIn("X-Correlation-ID", h.headers)

        deep = client.get("/api/v1/health/deep")
        self.assertEqual(deep.status_code, 200)
        self.assertIn("probes", deep.json())

        inc = client.get("/api/v1/incidents")
        self.assertEqual(inc.status_code, 200)
        self.assertGreaterEqual(inc.json()["total"], 1)

        ack = client.post("/api/v1/incidents/INC-1042/ack")
        self.assertEqual(ack.status_code, 200)
        self.assertTrue(ack.json()["acknowledged"])

        act = client.post("/api/v1/actions/deep-health-probe", json={"target_cloud": "aws"})
        self.assertEqual(act.status_code, 200)
        self.assertTrue(act.json()["accepted"])


if __name__ == "__main__":
    unittest.main()
