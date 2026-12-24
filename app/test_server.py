import json
import os
import threading
import unittest
from http.server import HTTPServer
from urllib.error import HTTPError
from urllib.request import urlopen

from server import AppHandler, build_health_payload, build_info_payload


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

    def test_not_found_returns_404(self) -> None:
        with self.assertRaises(HTTPError) as ctx:
            urlopen(f"http://127.0.0.1:{self.port}/missing")
        self.assertEqual(ctx.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
