"""Guard the anonymous published-project route in the bridge."""

import http.client
import importlib.util
import io
import os
import sys
import tempfile
import threading
import unittest
import uuid
from pathlib import Path


source_dir = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(source_dir))
os.environ.setdefault("BRIDGE_HOME", tempfile.gettempdir())
os.environ.setdefault("CREDENTIALS_DIRECTORY", tempfile.gettempdir())
os.environ.setdefault("PRIVATE_BACKEND", "seaweed")
os.environ.setdefault("PUBLIC_BACKEND", "native")
spec = importlib.util.spec_from_file_location("storage_bridge_test_module", source_dir / "bridge.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class PublicProjectContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        self.old_storage = bridge.api.STORAGE
        self.old_lookup = bridge.published_project_owner
        self.project_id = str(uuid.uuid4())
        self.owner_id = str(uuid.uuid4())
        bridge.api.STORAGE = bridge.api.Storage(root / "objects", root / "tmp", 1000, 4)
        relative = bridge.api.safe_relative_path(f"projects/{self.project_id}/code.json")
        payload = b'{"source":"public sample"}'
        bridge.api.STORAGE.put(self.owner_id, relative, io.BytesIO(payload), len(payload))
        bridge.published_project_owner = lambda project_id: self.owner_id
        self.server = bridge.api.ThreadingHTTPServer(("127.0.0.1", 0), bridge.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        bridge.api.STORAGE = self.old_storage
        bridge.published_project_owner = self.old_lookup
        self.temp.cleanup()

    def request(self, project_id):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        try:
            connection.request("GET", f"/api/v1/storage/public/projects/{project_id}/code")
            response = connection.getresponse()
            return response.status, response.read()
        finally:
            connection.close()

    def test_publication_lookup_controls_anonymous_read(self):
        status, body = self.request(self.project_id)
        self.assertEqual((status, body), (200, b'{"source":"public sample"}'))

        def unpublished(_project_id):
            raise bridge.api.ApiError(404, "Project code not found")

        bridge.published_project_owner = unpublished
        status, _ = self.request(self.project_id)
        self.assertEqual(status, 404)

    def test_malformed_project_id_is_not_public(self):
        status, _ = self.request("not-a-uuid")
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
