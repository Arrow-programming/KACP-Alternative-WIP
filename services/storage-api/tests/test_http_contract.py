"""Exercise the V1 object routes over HTTP without a production backend."""

import http.client
import json
import tempfile
import threading
import time
import unittest
import uuid
from pathlib import Path

from test_community import P256_G, namespace, scalar_multiply, sign_token


class HttpContractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.previous = {
            name: namespace[name]
            for name in ("STORAGE", "USER_QUOTA_BYTES", "MAX_OBJECTS_PER_USER", "JWT_PUBLIC_POINT", "JWT_KID", "JWT_ISSUER", "JWT_AUDIENCE")
        }
        root = Path(self.temp.name)
        namespace["STORAGE"] = namespace["Storage"](root / "objects", root / "tmp", 100, 4)
        namespace["USER_QUOTA_BYTES"] = 100
        namespace["MAX_OBJECTS_PER_USER"] = 4
        self.private = 7
        namespace["JWT_PUBLIC_POINT"] = scalar_multiply(self.private, P256_G)
        namespace["JWT_KID"] = "test-key"
        namespace["JWT_ISSUER"] = "https://example.supabase.co/auth/v1"
        namespace["JWT_AUDIENCE"] = "authenticated"
        self.owner = str(uuid.uuid4())
        self.other = str(uuid.uuid4())
        self.server = namespace["ThreadingHTTPServer"](("127.0.0.1", 0), namespace["ApiHandler"])
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        namespace.update(self.previous)
        self.temp.cleanup()

    def token(self, user_id):
        now = int(time.time())
        return sign_token(self.private, {
            "sub": user_id,
            "iss": namespace["JWT_ISSUER"],
            "aud": "authenticated",
            "iat": now,
            "exp": now + 60,
        })

    def request(self, method, path, token=None, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        fields = dict(headers or {})
        if token:
            fields["Authorization"] = "Bearer " + token
        if body is not None:
            fields["Content-Length"] = str(len(body))
        try:
            connection.request(method, path, body=body, headers=fields)
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            connection.close()

    def test_health_auth_and_object_lifecycle(self):
        status, _, body = self.request("GET", "/api/healthz")
        self.assertEqual((status, json.loads(body)), (200, {"status": "ok"}))

        status, _, body = self.request("GET", "/api/v1/storage/quota")
        self.assertEqual(status, 401)
        self.assertIn("error", json.loads(body))

        owner_token = self.token(self.owner)
        object_path = "/api/v1/storage/objects/projects/demo/code.json"
        status, headers, body = self.request("PUT", object_path, owner_token, b"sample")
        self.assertEqual(status, 201)
        self.assertEqual(json.loads(body)["object"]["size"], 6)
        etag = headers["ETag"]

        status, _, body = self.request("GET", object_path, owner_token)
        self.assertEqual((status, body), (200, b"sample"))

        status, _, _ = self.request("GET", object_path, owner_token, headers={"If-None-Match": etag})
        self.assertEqual(status, 304)

        status, _, _ = self.request("GET", object_path, self.token(self.other))
        self.assertEqual(status, 404)

        status, _, body = self.request("GET", "/api/v1/storage/quota", owner_token)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)["usedBytes"], 6)

        status, _, _ = self.request("DELETE", object_path, owner_token)
        self.assertEqual(status, 204)
        status, _, _ = self.request("GET", object_path, owner_token)
        self.assertEqual(status, 404)


if __name__ == "__main__":
    unittest.main()
