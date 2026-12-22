"""V2 object routes layered over the existing V1 handler and object backend.

The same process serves V1 routes through ``super()``. No data copy is needed:
both versions address the same configured STORAGE instance.
"""

import base64
import re
import threading
import urllib.parse
import uuid

import community as api
import v2_policy


WRITE_LOCK = threading.RLock()
V2_PREFIX = "/api/v2/storage/"
ERROR_CODES = {
    400: "invalid_request", 401: "unauthorized", 403: "forbidden",
    404: "not_found", 405: "method_not_allowed", 409: "conflict",
    411: "length_required",
    412: "precondition_failed", 413: "payload_too_large",
    429: "rate_limited", 503: "storage_unavailable",
}


def _cursor_for(user_id, path):
    token = (user_id + "\0" + path).encode("utf-8")
    return base64.urlsafe_b64encode(token).rstrip(b"=").decode("ascii")


def _cursor_path(user_id, token):
    if not token or len(token) > 500 or not re.fullmatch(r"[A-Za-z0-9_-]+", token):
        raise api.ApiError(400, "Invalid cursor")
    try:
        raw = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4)).decode("utf-8")
        owner, path = raw.split("\0", 1)
    except (ValueError, UnicodeDecodeError):
        raise api.ApiError(400, "Invalid cursor") from None
    if owner != user_id:
        raise api.ApiError(400, "Invalid cursor")
    return path


class V2StorageMixin:
    """Add V2 storage routes while retaining all inherited V1 routes."""

    def _v2_error(self, error):
        self._json(error.status, {"error": {
            "code": ERROR_CODES.get(int(error.status), "internal_error"),
            "message": error.message,
            "requestId": uuid.uuid4().hex,
        }})

    def _v2_parsed(self):
        parsed = urllib.parse.urlsplit(self.path)
        if not parsed.path.startswith(V2_PREFIX):
            return None
        try:
            pairs = (urllib.parse.parse_qs(parsed.query, keep_blank_values=True, strict_parsing=True)
                     if parsed.query else {})
        except ValueError:
            raise api.ApiError(400, "Invalid query") from None
        if any(len(values) != 1 for values in pairs.values()):
            raise api.ApiError(400, "Invalid query")
        return parsed.path, {name: values[0] for name, values in pairs.items()}, parsed.query

    def _v2_object_path(self, query, raw_query):
        if set(query) != {"path"}:
            raise api.ApiError(400, "Object path is required")
        # parse_qs already decodes once. Reject encoded separators and a second
        # decoding layer before the shared V1 path validator sees the path.
        if re.search(r"%(?:2f|5c|25)", raw_query, re.IGNORECASE) or "%" in query["path"]:
            raise api.ApiError(400, "Invalid object path")
        return api.safe_relative_path(query["path"])

    def do_OPTIONS(self):
        if not urllib.parse.urlsplit(self.path).path.startswith(V2_PREFIX):
            return super().do_OPTIONS()
        try:
            self._check_origin()
            requested = self.headers.get("Access-Control-Request-Method", "")
            if requested not in {"GET", "HEAD", "PUT", "DELETE"}:
                raise api.ApiError(405, "Method not allowed")
            self.send_response(204)
            self._security_headers()
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, PUT, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Content-Length, If-Match, If-None-Match")
            self.send_header("Access-Control-Max-Age", "3600")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except api.ApiError as error:
            self._v2_error(error)

    def _handle_get(self, include_body):
        if not urllib.parse.urlsplit(self.path).path.startswith(V2_PREFIX):
            return super()._handle_get(include_body)
        try:
            self._check_origin()
            user_id = self._user()
            path, query, raw_query = self._v2_parsed()
            if path == V2_PREFIX + "quota" and include_body and not query:
                used, count = api.STORAGE.usage(user_id)
                image_bytes, image_count = v2_policy.image_usage(user_id)
                used += image_bytes
                count += image_count
                limits = v2_policy.limits(user_id) if v2_policy.ACTIVE else {
                    "quota_bytes": api.USER_QUOTA_BYTES,
                    "max_objects": api.MAX_OBJECTS_PER_USER,
                    "max_object_bytes": api.MAX_OBJECT_BYTES,
                }
                return self._json(200, {
                    "quotaBytes": limits["quota_bytes"],
                    "usedBytes": used,
                    "remainingBytes": max(0, limits["quota_bytes"] - used),
                    "objectCount": count,
                    "maxObjects": limits["max_objects"],
                    "maxObjectBytes": limits["max_object_bytes"],
                })
            if path == V2_PREFIX + "objects" and include_body:
                if set(query) - {"limit", "cursor"}:
                    raise api.ApiError(400, "Invalid query")
                try:
                    limit = int(query.get("limit", "30"))
                except ValueError:
                    raise api.ApiError(400, "Invalid limit") from None
                if not 1 <= limit <= 100:
                    raise api.ApiError(400, "Invalid limit")
                rows = api.STORAGE.list(user_id)
                rows.sort(key=lambda item: item.path)
                if "cursor" in query:
                    last = _cursor_path(user_id, query["cursor"])
                    if last not in {row.path for row in rows}:
                        raise api.ApiError(400, "Invalid cursor")
                    rows = [row for row in rows if row.path > last]
                page = rows[:limit]
                next_cursor = _cursor_for(user_id, page[-1].path) if len(rows) > limit else None
                return self._json(200, {"items": [row.as_dict() for row in page], "nextCursor": next_cursor})
            if path == V2_PREFIX + "object":
                relative = self._v2_object_path(query, raw_query)
                blob, info = api.STORAGE.get(user_id, relative)
                etag = '"' + info.etag + '"'
                if self.headers.get("If-None-Match") == etag:
                    return self._send_bytes(304, headers={"ETag": etag}, include_body=False)
                data = blob.read_bytes() if include_body else b"\0" * info.size
                return self._send_bytes(200, data, content_type="application/octet-stream",
                                        headers={"ETag": etag, "Last-Modified": str(info.modified)},
                                        include_body=include_body)
            raise api.ApiError(405 if not include_body else 404, "Endpoint not found")
        except api.ApiError as error:
            self._v2_error(error)
        except (ValueError, UnicodeDecodeError):
            self._v2_error(api.ApiError(400, "Invalid query"))

    def do_PUT(self):
        if urllib.parse.urlsplit(self.path).path != V2_PREFIX + "object":
            with WRITE_LOCK:
                return super().do_PUT()
        try:
            self._check_origin()
            user_id = self._user()
            _, query, raw_query = self._v2_parsed()
            relative = self._v2_object_path(query, raw_query)
            if self.headers.get("Transfer-Encoding"):
                raise api.ApiError(411, "Content-Length required")
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                raise api.ApiError(411, "Content-Length required") from None
            with WRITE_LOCK:
                expected = self.headers.get("If-Match")
                if expected is not None:
                    try:
                        _, old = api.STORAGE.get(user_id, relative)
                    except api.ApiError as error:
                        if error.status == 404:
                            raise api.ApiError(412, "Object revision changed") from None
                        raise
                    if expected != '"' + old.etag + '"':
                        raise api.ApiError(412, "Object revision changed")
                info, created = api.STORAGE.put(user_id, relative, self.rfile, length)
            return self._json(201 if created else 200, {"object": info.as_dict()},
                              headers={"ETag": '"' + info.etag + '"'})
        except api.ApiError as error:
            self._v2_error(error)

    def do_DELETE(self):
        if urllib.parse.urlsplit(self.path).path != V2_PREFIX + "object":
            with WRITE_LOCK:
                return super().do_DELETE()
        try:
            self._check_origin()
            user_id = self._user()
            _, query, raw_query = self._v2_parsed()
            relative = self._v2_object_path(query, raw_query)
            with WRITE_LOCK:
                try:
                    api.STORAGE.delete(user_id, relative)
                except api.ApiError as error:
                    if error.status != 404:
                        raise
            self._send_bytes(204)
        except api.ApiError as error:
            self._v2_error(error)
