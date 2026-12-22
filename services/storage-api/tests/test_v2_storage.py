"""V1 and V2 storage routes must address identical objects in one process."""

import http.client
import json
import sys
import tempfile
import threading
import time
import unittest
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import community as api
from v2_storage import V2StorageMixin
from test_community import P256_G, scalar_multiply, sign_token


class Handler(V2StorageMixin, api.ApiHandler):
    pass


class V2ServerFixture(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.saved = {name: getattr(api, name) for name in (
            "STORAGE", "USER_QUOTA_BYTES", "MAX_OBJECT_BYTES", "MAX_OBJECTS_PER_USER",
            "JWT_PUBLIC_POINT", "JWT_KID", "JWT_ISSUER", "JWT_AUDIENCE",
        )}
        root = Path(self.temp.name)
        api.STORAGE = api.Storage(root / "objects", root / "tmp", 100, 4)
        api.USER_QUOTA_BYTES = 100
        api.MAX_OBJECT_BYTES = 100
        api.MAX_OBJECTS_PER_USER = 4
        self.private = 7
        api.JWT_PUBLIC_POINT = scalar_multiply(self.private, P256_G)
        api.JWT_KID = "test-key"
        api.JWT_ISSUER = "https://example.supabase.co/auth/v1"
        api.JWT_AUDIENCE = "authenticated"
        self.owner = str(uuid.uuid4())
        self.other = str(uuid.uuid4())
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        for name, value in self.saved.items():
            setattr(api, name, value)
        self.temp.cleanup()

    def token(self, user_id):
        now = int(time.time())
        return sign_token(self.private, {
            "sub": user_id, "iss": api.JWT_ISSUER, "aud": api.JWT_AUDIENCE,
            "iat": now, "exp": now + 60,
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

class V2StorageTests(V2ServerFixture):
    def test_v1_and_v2_share_objects_without_a_second_service(self):
        owner = self.token(self.owner)
        old = "/api/v1/storage/objects/projects/demo/code.json"
        new = "/api/v2/storage/object?path=projects/demo/code.json"

        status, _, _ = self.request("PUT", old, owner, b"first")
        self.assertEqual(status, 201)
        status, headers, body = self.request("GET", new, owner)
        self.assertEqual((status, body), (200, b"first"))
        first_etag = headers["ETag"]

        status, _, body = self.request("GET", "/api/v2/storage/quota", owner)
        self.assertEqual(status, 200, body)
        self.assertEqual((status, json.loads(body)["usedBytes"]), (200, 5))
        status, _, body = self.request("GET", "/api/v2/storage/objects?limit=1", owner)
        self.assertEqual((status, json.loads(body)["items"][0]["path"]),
                         (200, "projects/demo/code.json"))

        status, _, body = self.request("PUT", new, owner, b"second",
                                       {"If-Match": first_etag})
        self.assertEqual((status, json.loads(body)["object"]["size"]), (200, 6))
        status, _, body = self.request("GET", old, owner)
        self.assertEqual((status, body), (200, b"second"))
        status, _, body = self.request("PUT", new, owner, b"stale",
                                       {"If-Match": first_etag})
        self.assertEqual((status, json.loads(body)["error"]["code"]),
                         (412, "precondition_failed"))
        status, headers, body = self.request("HEAD", new, owner)
        self.assertEqual((status, body, headers["Content-Length"]), (200, b"", "6"))

        status, _, body = self.request("GET", new, self.token(self.other))
        self.assertEqual((status, json.loads(body)["error"]["code"]), (404, "not_found"))
        self.assertEqual(self.request("DELETE", new, owner)[0], 204)
        self.assertEqual(self.request("DELETE", new, owner)[0], 204)

    def test_bad_query_and_cross_user_cursor_are_rejected(self):
        owner = self.token(self.owner)
        self.assertEqual(self.request("GET", "/api/v2/storage/object?path=../x", owner)[0], 400)
        self.assertEqual(self.request("GET", "/api/v2/storage/object?path=one%2Ftwo", owner)[0], 400)
        self.assertEqual(self.request("GET", "/api/v2/storage/object?path=x&path=y", owner)[0], 400)
        self.request("PUT", "/api/v2/storage/object?path=a", owner, b"a")
        self.request("PUT", "/api/v2/storage/object?path=b", owner, b"b")
        status, _, body = self.request("GET", "/api/v2/storage/objects?limit=1", owner)
        self.assertEqual(status, 200)
        cursor = json.loads(body)["nextCursor"]
        self.assertTrue(cursor)
        status, _, body = self.request("GET", f"/api/v2/storage/objects?cursor={cursor}", self.token(self.other))
        self.assertEqual((status, json.loads(body)["error"]["code"]), (400, "invalid_request"))


if __name__ == "__main__":
    unittest.main()
