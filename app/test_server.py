import json
import os
import threading
import unittest
from http.server import HTTPServer
from urllib.error import HTTPError
from urllib.request import urlopen

from server import AppHandler, build_health_payload, build_info_payload, build_multicloud_billing


class TestTerraformWebApp(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        os.environ["APP_ENV"] = "test"
        cls.server = HTTPServer(("127.0.0.1", 0), AppHandler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def test_health_payload(self) -> None:
        payload = build_health_payload()
        self.assertEqual(payload["status"], "UP")

    def test_info_payload_uses_env(self) -> None:
        payload = build_info_payload()
        self.assertEqual(payload["environment"], "test")
        self.assertIn("hostname", payload)

    def test_health_endpoint(self) -> None:
        with urlopen(f"http://127.0.0.1:{self.port}/health") as resp:
            self.assertEqual(resp.status, 200)
            data = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(data["status"], "UP")

    def test_info_endpoint(self) -> None:
        with urlopen(f"http://127.0.0.1:{self.port}/info") as resp:
            self.assertEqual(resp.status, 200)
            data = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(data["environment"], "test")

    def test_root_html_endpoint(self) -> None:
        with urlopen(f"http://127.0.0.1:{self.port}/") as resp:
            self.assertEqual(resp.status, 200)
            html = resp.read().decode("utf-8")
            self.assertIn("Terraform Multi-Tier AWS Web Application", html)
            self.assertIn("OmniCloud", html)

    def test_multicloud_billing_all_usd(self) -> None:
        with urlopen(f"http://127.0.0.1:{self.port}/api/v1/multicloud/billing?provider=all&currency=USD") as resp:
            self.assertEqual(resp.status, 200)
            data = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(data["currency"], "USD")
            self.assertEqual(data["provider_filter"], "all")
            providers = {svc["provider"] for svc in data["services"]}
            self.assertEqual(providers, {"aws", "azure", "gcp"})

    def test_multicloud_billing_filter_and_inr(self) -> None:
        usd = build_multicloud_billing(provider="azure", currency="USD")
        inr = build_multicloud_billing(provider="azure", currency="INR")
        self.assertTrue(all(svc["provider"] == "azure" for svc in usd["services"]))
        self.assertGreater(inr["summary"]["total_spend"], usd["summary"]["total_spend"])

    def test_multicloud_csv_export(self) -> None:
        with urlopen(f"http://127.0.0.1:{self.port}/api/v1/multicloud/export.csv?provider=gcp&currency=USD") as resp:
            self.assertEqual(resp.status, 200)
            self.assertIn("text/csv", resp.headers.get("Content-Type", ""))
            body = resp.read().decode("utf-8")
            self.assertIn("Provider,Service,Category,Cost (USD)", body)
            self.assertIn("GCP,Cloud Run", body)
            self.assertNotIn("AWS,", body)

    def test_not_found_returns_404(self) -> None:
        with self.assertRaises(HTTPError) as ctx:
            urlopen(f"http://127.0.0.1:{self.port}/missing")
        self.assertEqual(ctx.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
