"""Operator-defined fields and methods work without restarting the V2 server."""

import json
from pathlib import Path
import sys
import threading
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import community as api
import v2_code
import v2_policy
import v2_social
from test_v2_social import FakeRights
from test_v2_storage import V2ServerFixture
from v2_code import V2CodeMixin
from v2_content import V2ContentMixin
from v2_policy import PolicyStore, V2PolicyMixin
from v2_records import RecordStore
from v2_social import V2SocialMixin
from v2_storage import V2StorageMixin


class Handler(V2PolicyMixin, V2ContentMixin, V2CodeMixin, V2StorageMixin,
              V2SocialMixin, api.ApiHandler):
    pass


class Rights(FakeRights):
    def can_edit(self, project_id, user_id, token):
        row = self.project(project_id, token)
        if user_id != self.owner and user_id not in self.members:
            raise api.ApiError(403, "Project edit not allowed")
        return row


class ContentTests(V2ServerFixture):
    def setUp(self):
        super().setUp()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.project = str(uuid.uuid4())
        self.rights = Rights(self.owner, self.project)
        self.prior = (v2_policy.ACTIVE, v2_social.RECORDS, v2_social.PERMISSIONS,
                      v2_code.PERMISSIONS)
        root = Path(self.temp.name)
        v2_policy.ACTIVE = PolicyStore(root / "policy.sqlite")
        v2_social.RECORDS = RecordStore(root / "records.sqlite")
        v2_social.PERMISSIONS = self.rights
        v2_code.PERMISSIONS = self.rights

    def tearDown(self):
        v2_social.RECORDS.db.close()
        (v2_policy.ACTIVE, v2_social.RECORDS, v2_social.PERMISSIONS,
         v2_code.PERMISSIONS) = self.prior
        super().tearDown()

    def call(self, method, path, actor=None, data=None, headers=None):
        body = json.dumps(data).encode() if data is not None else None
        fields = dict(headers or {})
        if body is not None:
            fields["Content-Type"] = "application/json"
        status, response_headers, raw = self.request(method, path,
            self.token(actor) if actor else None, body, fields)
        return status, response_headers, json.loads(raw) if raw else None

    def test_live_definition_quota_and_method_switch(self):
        definition = {"scope": "user", "public": True,
                      "fields": {"title": {"type": "string", "required": True, "maxLength": 80}},
                      "maxBytes": 1024, "maxPerUser": 1,
                      "methods": ["GET", "POST", "PATCH", "DELETE"]}
        operator = PolicyStore(v2_policy.ACTIVE.path)
        operator.set_content_kind("lesson_note", definition)
        base = "/api/v2/content/lesson_note"
        preflight, preflight_headers, _ = self.request("OPTIONS", base, headers={
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type,idempotency-key",
        })
        self.assertEqual(preflight, 204)
        self.assertIn("Idempotency-Key", preflight_headers["Access-Control-Allow-Headers"])
        self.assertIn("If-None-Match", preflight_headers["Access-Control-Allow-Headers"])
        key = str(uuid.uuid4())
        status, _, created = self.call("POST", base, self.owner,
                                       {"data": {"title": "Hello"}},
                                       {"Idempotency-Key": key})
        self.assertEqual(status, 201, created)
        self.assertEqual(self.call("POST", base, self.owner,
                                   {"data": {"title": "Hello"}},
                                   {"Idempotency-Key": key})[2]["id"], created["id"])
        self.assertEqual(self.call("POST", base, self.owner,
                                   {"data": {"title": "Second"}},
                                   {"Idempotency-Key": str(uuid.uuid4())})[0], 409)
        item = base + "/" + created["id"]
        self.assertEqual(self.call("GET", item)[2]["data"], {"title": "Hello"})
        operator.set_method("content", "GET", False)
        self.assertEqual(self.call("GET", item)[0], 405)
        operator.set_method("content", "GET", True)
        changed = {**definition, "fields": {**definition["fields"],
            "summary": {"type": "string", "required": False, "maxLength": 80}}}
        operator.set_content_kind("lesson_note", changed)
        _, headers, _ = self.call("GET", item, self.owner)
        status, _, updated = self.call("PATCH", item, self.owner,
                                       {"data": {"summary": "Updated"}},
                                       {"If-Match": headers["ETag"]})
        self.assertEqual((status, updated["definitionVersion"]), (200, 2))
        self.assertEqual(updated["data"]["summary"], "Updated")
        self.assertEqual(self.call("PATCH", item, self.other,
                                   {"data": {"summary": "Wrong"}},
                                   {"If-Match": headers["ETag"]})[0], 404)

    def test_private_and_project_access(self):
        operator = PolicyStore(v2_policy.ACTIVE.path)
        definition = {"scope": "project", "public": False,
                      "fields": {"note": {"type": "string", "required": True, "maxLength": 60}},
                      "maxBytes": 1024, "maxPerUser": 10,
                      "methods": ["GET", "POST", "PATCH", "DELETE"]}
        operator.set_content_kind("review_note", definition)
        base = "/api/v2/content/review_note"
        status, _, created = self.call("POST", base, self.owner,
                                       {"projectId": self.project, "data": {"note": "Private"}},
                                       {"Idempotency-Key": str(uuid.uuid4())})
        self.assertEqual(status, 201)
        item = base + "/" + created["id"]
        self.assertEqual(self.call("GET", item)[0], 404)
        self.assertEqual(self.call("GET", item, self.owner)[0], 200)
        self.assertEqual(self.call("GET", item, self.other)[0], 404)
        _, headers, _ = self.call("GET", item, self.owner)
        self.assertEqual(self.call("DELETE", item, self.owner,
                                   headers={"If-Match": headers["ETag"]})[0], 204)
        self.assertEqual(self.call("GET", item, self.owner)[0], 404)
