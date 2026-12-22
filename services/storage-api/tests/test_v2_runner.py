"""Exercise the composed runner, including V1 routes that pass every V2 mixin."""

import os
import json
from pathlib import Path
import threading
from unittest.mock import patch

from test_v2_storage import V2ServerFixture
import community as api
import v2_images
import v2_policy

with patch.dict(os.environ, {
    "BRIDGE_HOME": os.path.join(os.path.dirname(__file__), "unused-bridge-home"),
    "BRIDGE_SOURCE": os.path.join(os.path.dirname(__file__), "unused-bridge-source"),
    "CREDENTIALS_DIRECTORY": os.path.join(os.path.dirname(__file__), "unused-creds"),
}):
    import v2


class V2RunnerTests(V2ServerFixture):
    def setUp(self):
        super().setUp()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), v2.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def test_v1_write_and_v2_read_in_same_runner(self):
        token = self.token(self.owner)
        self.assertEqual(self.request("GET", "/api/healthz")[0], 200)
        self.assertEqual(self.request("GET", "/api/v1/storage/quota", token)[0], 200)
        old = "/api/v1/storage/objects/projects/demo/code.json"
        new = "/api/v2/storage/object?path=projects/demo/code.json"
        self.assertEqual(self.request("PUT", old, token, b"legacy")[0], 201)
        self.assertEqual(self.request("GET", new, token)[2], b"legacy")
        self.assertEqual(self.request("PUT", new, token, b"replaced")[0], 200)
        self.assertEqual(self.request("GET", old, token)[2], b"replaced")
        self.assertEqual(self.request("DELETE", old, token)[0], 204)
        self.assertEqual(self.request("GET", new, token)[0], 404)

    def test_v1_and_v2_quota_report_live_policy_without_restart(self):
        class Images:
            def usage(self, _user):
                return 3, 1

        prior = v2_policy.ACTIVE, v2_images.IMAGE_STORE
        try:
            policy = v2_policy.PolicyStore(Path(self.temp.name) / "policy.sqlite")
            v2_policy.ACTIVE, v2_images.IMAGE_STORE = policy, Images()
            token = self.token(self.owner)
            policy.set_limit("global", "quota_bytes", 100)
            for route in ("/api/v1/storage/quota", "/api/v2/storage/quota"):
                status, _, raw = self.request("GET", route, token)
                self.assertEqual((status, json.loads(raw)["usedBytes"]), (200, 3))
                self.assertEqual(json.loads(raw)["quotaBytes"], 100)
            policy.set_limit("global", "quota_bytes", 200)
            status, _, raw = self.request("GET", "/api/v1/storage/quota", token)
            self.assertEqual((status, json.loads(raw)["quotaBytes"]), (200, 200))
        finally:
            v2_policy.ACTIVE, v2_images.IMAGE_STORE = prior
