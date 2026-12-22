"""Project-code routes backed by the same object store as V1."""

import json
import re
import urllib.parse
import uuid

import community as api
import v2_policy
from v2_permissions import ProjectPermissions
from v2_storage import WRITE_LOCK


CODE_ROUTE = re.compile(r"^/api/v2/projects/([0-9a-fA-F-]{36})/code$")
PERMISSIONS = None  # Tests may inject a permission provider; production uses Supabase.


class V2CodeMixin:
    def _project_code_id(self):
        parsed = urllib.parse.urlsplit(self.path)
        match = CODE_ROUTE.fullmatch(parsed.path)
        if not match:
            return None
        if parsed.query:
            raise api.ApiError(400, "Unexpected query")
        try:
            value = str(uuid.UUID(match.group(1)))
        except ValueError:
            raise api.ApiError(404, "Project not found") from None
        if value != match.group(1).lower():
            raise api.ApiError(404, "Project not found")
        return value

    @staticmethod
    def _code_path(project_id):
        return api.safe_relative_path("projects/" + project_id + "/code.json")

    @staticmethod
    def _project_permissions():
        return PERMISSIONS or ProjectPermissions()

    def _optional_user(self):
        authorization = self.headers.get("Authorization", "")
        if not authorization:
            return None, None
        if not authorization.startswith("Bearer "):
            raise api.ApiError(401, "Invalid access token")
        token = authorization[7:].strip()
        return api.verify_jwt(token), token

    def _handle_get(self, include_body):
        try:
            project_id = self._project_code_id()
            if project_id is None:
                return super()._handle_get(include_body)
            self._check_origin()
            user_id, token = self._optional_user()
            project = self._project_permissions().can_read(project_id, user_id, token)
            blob, info = api.STORAGE.get(project["author_id"], self._code_path(project_id))
            etag = '"' + info.etag + '"'
            if self.headers.get("If-None-Match") == etag:
                return self._send_bytes(304, headers={"ETag": etag}, include_body=False)
            data = blob.read_bytes() if include_body else b"\0" * info.size
            return self._send_bytes(200, data,
                                    content_type="application/json; charset=utf-8",
                                    headers={"ETag": etag}, include_body=include_body)
        except api.ApiError as error:
            self._v2_error(error)
        except (OSError, ValueError):
            self._v2_error(api.ApiError(503, "Project code unavailable"))

    def do_PUT(self):
        try:
            project_id = self._project_code_id()
            if project_id is None:
                return super().do_PUT()
            self._check_origin()
            user_id = self._user()
            token = self.headers["Authorization"][7:].strip()
            project = self._project_permissions().can_edit(project_id, user_id, token)
            if self.headers.get("Content-Type", "").split(";", 1)[0].lower() != "application/json":
                raise api.ApiError(400, "JSON content type required")
            if self.headers.get("Transfer-Encoding"):
                raise api.ApiError(411, "Content-Length required")
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                raise api.ApiError(411, "Content-Length required") from None
            max_bytes = (v2_policy.limits(project["author_id"])["max_object_bytes"]
                         if v2_policy.ACTIVE else api.MAX_OBJECT_BYTES)
            if not 0 < length <= max_bytes:
                raise api.ApiError(413, "Project code exceeds size limit")
            payload = self.rfile.read(length)
            if len(payload) != length:
                raise api.ApiError(400, "Incomplete project code")
            try:
                code = json.loads(payload)
            except (UnicodeDecodeError, ValueError):
                raise api.ApiError(400, "Invalid project code JSON") from None
            if not isinstance(code, dict) or code.get("format") not in ("pjs", "multifile"):
                raise api.ApiError(400, "Invalid project code format")
            relative = self._code_path(project_id)
            with WRITE_LOCK:
                try:
                    _, old = api.STORAGE.get(project["author_id"], relative)
                except api.ApiError as error:
                    if error.status != 404:
                        raise
                    old = None
                expected = self.headers.get("If-Match")
                if old and expected != '"' + old.etag + '"':
                    raise api.ApiError(412, "Project code revision changed")
                if not old and expected is not None:
                    raise api.ApiError(412, "Project code revision changed")
                import io
                info, _ = api.STORAGE.put(project["author_id"], relative, io.BytesIO(payload), len(payload))
            return self._json(200, {"revision": info.etag, "etag": '"' + info.etag + '"'},
                              headers={"ETag": '"' + info.etag + '"'})
        except api.ApiError as error:
            self._v2_error(error)
        except (OSError, ValueError):
            self._v2_error(api.ApiError(503, "Project code unavailable"))

    def do_DELETE(self):
        try:
            project_id = self._project_code_id()
            if project_id is None:
                return super().do_DELETE()
            self._check_origin()
            user_id = self._user()
            token = self.headers["Authorization"][7:].strip()
            project = self._project_permissions().can_delete(project_id, user_id, token)
            with WRITE_LOCK:
                try:
                    api.STORAGE.delete(project["author_id"], self._code_path(project_id))
                except api.ApiError as error:
                    if error.status != 404:
                        raise
            self._send_bytes(204)
        except api.ApiError as error:
            self._v2_error(error)
        except (OSError, ValueError):
            self._v2_error(api.ApiError(503, "Project code unavailable"))

    def do_OPTIONS(self):
        try:
            project_id = self._project_code_id()
            if project_id is None:
                return super().do_OPTIONS()
            self._check_origin()
            method = self.headers.get("Access-Control-Request-Method", "")
            if method not in {"GET", "HEAD", "PUT", "DELETE"}:
                raise api.ApiError(405, "Method not allowed")
            self.send_response(204)
            self._security_headers()
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, PUT, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Content-Length, If-Match, If-None-Match")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except api.ApiError as error:
            self._v2_error(error)
