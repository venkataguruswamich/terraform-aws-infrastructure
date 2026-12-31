"""Unit & contract tests for cloude-ops FastAPI backend."""

import ast
import importlib.util
import unittest
from pathlib import Path

MAIN_PY = Path(__file__).resolve().parent / "main.py"
REQ_TXT = Path(__file__).resolve().parent / "requirements.txt"


class TestCloudeOpsBackend(unittest.TestCase):
    def test_main_syntax_valid(self) -> None:
        source = MAIN_PY.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(MAIN_PY))
        self.assertIsNotNone(tree)

    def test_required_endpoints_declared(self) -> None:
        source = MAIN_PY.read_text(encoding="utf-8")
        required = [
            '@app.get("/health"',
            '@app.get("/info"',
            '@app.get("/api/overview"',
            '@app.get("/api/finops"',
            '@app.get("/api/security/audit"',
            '@app.post("/api/chaos/simulate"',
            '@app.get("/api/logs"',
            '@app.websocket("/ws/telemetry"',
        ]
        for marker in required:
            self.assertIn(marker, source, f"Missing endpoint declaration: {marker}")

    def test_health_service_name(self) -> None:
        source = MAIN_PY.read_text(encoding="utf-8")
        self.assertIn('service="cloude-ops"', source)
        self.assertIn('"status": "UP"' if False else 'status="UP"', source)

    def test_requirements_include_fastapi_and_boto3(self) -> None:
        reqs = REQ_TXT.read_text(encoding="utf-8").lower()
        for pkg in ("fastapi", "uvicorn", "boto3", "pydantic", "websockets"):
            self.assertIn(pkg, reqs)

    def test_fastapi_endpoints_live_if_installed(self) -> None:
        if importlib.util.find_spec("fastapi") is None or importlib.util.find_spec("httpx") is None:
            self.skipTest("fastapi/httpx not installed in base python env; AST contract checks passed")
        from fastapi.testclient import TestClient  # type: ignore
        import main  # type: ignore

        client = TestClient(main.app)
        h = client.get("/health")
        self.assertEqual(h.status_code, 200)
        self.assertEqual(h.json()["status"], "UP")
        self.assertEqual(h.json()["service"], "cloude-ops")

        info = client.get("/info")
        self.assertEqual(info.status_code, 200)
        self.assertEqual(info.json()["service"], "cloude-ops")

        ov = client.get("/api/overview?cloud=aws&env=prod")
        self.assertEqual(ov.status_code, 200)
        self.assertIn("kpis", ov.json())

        sim = client.post("/api/chaos/simulate", json={"target_cloud": "aws", "cpu_target_percent": 82, "duration_sec": 30})
        self.assertEqual(sim.status_code, 200)
        self.assertTrue(sim.json()["accepted"])


if __name__ == "__main__":
    unittest.main()
