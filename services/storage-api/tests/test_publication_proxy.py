"""The loopback helper forwards only the Supabase lookups used by V2."""

import http.client
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import threading
import unittest
import urllib.parse
import uuid
from unittest.mock import patch


SOURCE = Path(__file__).resolve().parents[1] / "publication_lookup.py"
sys.path.insert(0, str(SOURCE.parent))
from v2_discovery import PublicCatalog
from v2_permissions import ProjectPermissions
with patch.dict(os.environ, {
    "SUPABASE_URL": "https://example.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "public-key",
    "LISTEN_HOST": "127.0.0.1",
    "ALLOWED_CLIENT_IP": "127.0.0.1",
}):
    spec = importlib.util.spec_from_file_location("publication_proxy_test", SOURCE)
    helper = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)


class Response(io.BytesIO):
    status = 200


class Opener:
    def __init__(self):
        self.calls = []

    def open(self, request, timeout):
        self.calls.append(request)
        return Response(b"[]")


class ProxyTests(unittest.TestCase):
    def setUp(self):
        self.server = helper.ThreadingHTTPServer(("127.0.0.1", 0), helper.Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.opener = Opener()
        self.patcher = patch.object(helper, "build_opener", return_value=self.opener)
        self.patcher.start()

    def tearDown(self):
        self.patcher.stop()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)

    def request(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        try:
            connection.request(method, path, body=body, headers=headers or {})
            response = connection.getresponse()
            return response.status, response.read()
        finally:
            connection.close()

    def test_public_catalog_and_user_permission_queries_are_forwarded(self):
        catalog = urllib.parse.urlencode({
            "select": helper.CATALOG_SELECT, "is_published": "eq.true",
            "order": "id.asc", "limit": "200", "offset": "0",
        })
        status, _ = self.request("GET", f"/v1/supabase/rest/v1/projects?{catalog}")
        self.assertEqual(status, 200)
        self.assertIn("is_published=eq.true", self.opener.calls[-1].full_url)
        self.assertEqual(self.opener.calls[-1].get_header("Authorization"), "Bearer public-key")

        project_id = str(uuid.uuid4())
        query = urllib.parse.urlencode({"id": "eq." + project_id,
                                        "select": "id,author_id,is_published,vote_count", "limit": "1"})
        status, _ = self.request("GET", f"/v1/supabase/rest/v1/projects?{query}",
                                 headers={"Authorization": "Bearer user-token"})
        self.assertEqual(status, 200)
        self.assertEqual(self.opener.calls[-1].get_header("Authorization"), "Bearer user-token")

    def test_mutations_and_unapproved_tables_are_rejected(self):
        status, _ = self.request("GET", "/v1/supabase/rest/v1/projects?select=*")
        self.assertEqual(status, 400)
        status, _ = self.request("GET", "/v1/supabase/rest/v1/auth.users?select=*")
        self.assertEqual(status, 400)
        status, _ = self.request("POST", "/v1/supabase/rest/v1/projects", b"{}",
                                 {"Content-Type": "application/json"})
        self.assertEqual(status, 400)
        self.assertEqual(self.opener.calls, [])

    def test_v2_readers_use_loopback_helper(self):
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co",
                                  "SUPABASE_PUBLISHABLE_KEY": "public-key",
                                  "PUBLICATION_LOOKUP_URL": "http://127.0.0.1:18749"}):
            rights = ProjectPermissions(opener=self.opener)
            self.assertEqual(rights._rows("projects", {"select": "id", "limit": "1"}, None), [])
            self.assertTrue(self.opener.calls[-1].full_url.startswith(
                "http://127.0.0.1:18749/v1/supabase/rest/v1/projects?"))
            catalog = PublicCatalog(opener=self.opener)
            self.assertEqual(catalog.all_published(), [])
            self.assertTrue(self.opener.calls[-1].full_url.startswith(
                "http://127.0.0.1:18749/v1/supabase/rest/v1/projects?"))


if __name__ == "__main__":
    unittest.main()
