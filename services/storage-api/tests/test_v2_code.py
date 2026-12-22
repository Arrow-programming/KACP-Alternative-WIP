"""Project code is keyed to project ownership and gated by live permissions."""

import json
import uuid

from test_v2_storage import V2ServerFixture
import v2_code
from v2_code import V2CodeMixin
from v2_storage import V2StorageMixin
import community as api


class FakePermissions:
    def __init__(self, project_id, owner_id, contributor_id):
        self.project_id = project_id
        self.owner_id = owner_id
        self.contributor_id = contributor_id
        self.published = False

    def _row(self, project_id):
        if project_id != self.project_id:
            raise api.ApiError(404, "Project not found")
        return {"id": project_id, "author_id": self.owner_id, "is_published": self.published}

    def can_read(self, project_id, user_id=None, token=None):
        row = self._row(project_id)
        if self.published or user_id in (self.owner_id, self.contributor_id):
            return row
        raise api.ApiError(404, "Project not found")

    def can_edit(self, project_id, user_id, token):
        row = self._row(project_id)
        if user_id in (self.owner_id, self.contributor_id):
            return row
        raise api.ApiError(403, "Project edit not allowed")

    def can_delete(self, project_id, user_id, token):
        row = self._row(project_id)
        if user_id == self.owner_id:
            return row
        raise api.ApiError(403, "Project deletion not allowed")


class Handler(V2CodeMixin, V2StorageMixin, api.ApiHandler):
    pass


class V2CodeTests(V2ServerFixture):
    def setUp(self):
        super().setUp()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        import threading
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.project_id = str(uuid.uuid4())
        self.contributor_id = str(uuid.uuid4())
        self.permissions = FakePermissions(self.project_id, self.owner, self.contributor_id)
        self.previous_permissions = v2_code.PERMISSIONS
        v2_code.PERMISSIONS = self.permissions

    def tearDown(self):
        v2_code.PERMISSIONS = self.previous_permissions
        super().tearDown()

    def test_code_owner_contributor_and_public_read(self):
        path = f"/api/v2/projects/{self.project_id}/code"
        payload = json.dumps({"format": "pjs", "source": "rect(1,2,3,4)"}).encode()
        status, headers, body = self.request("PUT", path, self.token(self.owner), payload,
                                             {"Content-Type": "application/json"})
        self.assertEqual(status, 200, body)
        etag = headers["ETag"]
        self.assertEqual(self.request("GET", path)[0], 404)
        status, _, body = self.request("GET", path, self.token(self.contributor_id))
        self.assertEqual((status, body), (200, payload))
        self.permissions.published = True
        self.assertEqual(self.request("GET", path)[0], 200)

        revised = json.dumps({"format": "pjs", "source": "ellipse(1,2,3,4)"}).encode()
        status, _, body = self.request("PUT", path, self.token(self.contributor_id), revised,
                                       {"Content-Type": "application/json", "If-Match": etag})
        self.assertEqual(status, 200, body)
        # A contributor update replaces the owner's canonical object.
        owner_path = f"/api/v1/storage/objects/projects/{self.project_id}/code.json"
        self.assertEqual(self.request("GET", owner_path, self.token(self.owner))[2], revised)
        self.assertEqual(self.request("GET", owner_path, self.token(self.contributor_id))[0], 404)
        self.assertEqual(self.request("PUT", path, self.token(self.owner), revised,
                                      {"Content-Type": "application/json", "If-Match": etag})[0], 412)
        self.assertEqual(self.request("DELETE", path, self.token(self.contributor_id))[0], 403)
        self.assertEqual(self.request("DELETE", path, self.token(self.owner))[0], 204)
