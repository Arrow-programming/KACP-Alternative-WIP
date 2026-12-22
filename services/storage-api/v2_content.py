"""Bounded, operator-defined V2 content with fixed authorization templates."""

from datetime import datetime, timezone
import hashlib
import json
import re
import sqlite3
import urllib.parse
import uuid

import community as api
import v2_policy
from v2_social import canonical_uuid, page_cursor


ROUTE = re.compile(r"^/api/v2/content/([a-z][a-z0-9_-]{0,47})(?:/([0-9a-fA-F-]{36}))?$")


def _now():
    return datetime.now(timezone.utc).isoformat()


def _validate_data(definition, data, partial=False):
    if not isinstance(data, dict) or set(data) - set(definition["fields"]):
        raise api.ApiError(400, "Invalid content fields")
    if not partial and any(rule["required"] and name not in data
                           for name, rule in definition["fields"].items()):
        raise api.ApiError(400, "Required content field missing")
    if partial and not data:
        raise api.ApiError(400, "Empty content update")
    for name, value in data.items():
        rule = definition["fields"][name]
        if rule["type"] == "string":
            if not isinstance(value, str) or len(value) > rule["maxLength"]:
                raise api.ApiError(400, "Invalid content field")
        elif rule["type"] == "integer":
            if type(value) is not int or abs(value) > 1_000_000_000:
                raise api.ApiError(400, "Invalid content field")
        elif type(value) is not bool:
            raise api.ApiError(400, "Invalid content field")
    encoded = json.dumps(data, separators=(",", ":"), sort_keys=True, ensure_ascii=False).encode()
    if len(encoded) > definition["maxBytes"]:
        raise api.ApiError(413, "Content exceeds size limit")
    return encoded.decode()


def _etag(row):
    raw = (row["payload"] + row["updated_at"]).encode()
    return '"' + hashlib.sha256(raw).hexdigest() + '"'


def _result(row):
    return {"id": row["id"], "kind": row["kind"], "ownerId": row["owner_id"],
            "projectId": row["project_id"], "data": json.loads(row["payload"]),
            "definitionVersion": row["definition_version"],
            "createdAt": row["created_at"], "updatedAt": row["updated_at"]}


class V2ContentMixin:
    def _content_route(self):
        parsed = urllib.parse.urlsplit(self.path)
        if not parsed.path.startswith("/api/v2/content/"):
            return None
        match = ROUTE.fullmatch(parsed.path)
        if not match:
            raise api.ApiError(404, "Content route not found")
        kind = match.group(1)
        item = canonical_uuid(match.group(2)) if match.group(2) else None
        definition = v2_policy.ACTIVE.content_kind(kind) if v2_policy.ACTIVE else None
        if definition is None:
            raise api.ApiError(404, "Content kind not found")
        return parsed, kind, item, definition

    @staticmethod
    def _content_method(definition, method):
        if method not in definition["methods"]:
            raise api.ApiError(405, "Method disabled")

    def _content_readable(self, row, definition, viewer, token):
        if definition["scope"] == "user":
            if not definition["public"] and row["owner_id"] != viewer:
                raise api.ApiError(404, "Content not found")
        elif definition["public"]:
            self._project_permissions().can_read(row["project_id"], viewer, token)
        else:
            if not viewer:
                raise api.ApiError(404, "Content not found")
            try:
                self._project_permissions().can_edit(row["project_id"], viewer, token)
            except api.ApiError as error:
                if error.status == 403:
                    raise api.ApiError(404, "Content not found") from None
                raise

    def _content_writable(self, row, definition, actor, token):
        if row["owner_id"] != actor:
            raise api.ApiError(404, "Content not found")
        if definition["scope"] == "project":
            self._project_permissions().can_edit(row["project_id"], actor, token)

    def _handle_get(self, include_body):
        try:
            route = self._content_route()
            if route is None:
                return super()._handle_get(include_body)
            self._check_origin()
            parsed, kind, item, definition = route
            self._content_method(definition, "GET")
            viewer, token = self._optional_user()
            store = self._records()
            if item:
                if parsed.query:
                    raise api.ApiError(400, "Unexpected query")
                row = store.one("SELECT * FROM content_records WHERE kind=? AND id=? AND deleted_at IS NULL",
                                (kind, item))
                if not row:
                    raise api.ApiError(404, "Content not found")
                self._content_readable(row, definition, viewer, token)
                etag = _etag(row)
                if self.headers.get("If-None-Match") == etag:
                    return self._send_bytes(304, headers={"ETag": etag}, include_body=False)
                if not include_body:
                    return self._send_bytes(200, content_type="application/json",
                                            headers={"ETag": etag}, include_body=False)
                return self._json(200, _result(row), headers={"ETag": etag})
            limit, cursor, query = self._page(parsed, ("ownerId", "projectId"))
            if definition["scope"] == "user":
                if "projectId" in query:
                    raise api.ApiError(400, "Unexpected project ID")
                owner = canonical_uuid(query["ownerId"]) if "ownerId" in query else viewer
                if not owner or (not definition["public"] and owner != viewer):
                    raise api.ApiError(404, "Content not found")
                where, target = "owner_id", owner
            else:
                if "ownerId" in query or "projectId" not in query:
                    raise api.ApiError(400, "Project ID required")
                target = canonical_uuid(query["projectId"])
                if definition["public"]:
                    self._project_permissions().can_read(target, viewer, token)
                elif viewer:
                    self._project_permissions().can_edit(target, viewer, token)
                else:
                    raise api.ApiError(404, "Content not found")
                where = "project_id"
            sql = f"SELECT * FROM content_records WHERE kind=? AND {where}=? AND deleted_at IS NULL"
            args = [kind, target]
            if cursor:
                sql += " AND (created_at,id)<(?,?)"
                args.extend(cursor)
            rows = store.read(sql + " ORDER BY created_at DESC,id DESC LIMIT ?", (*args, limit + 1))
            page = rows[:limit]
            next_cursor = page_cursor(page[-1]["created_at"], page[-1]["id"]) if len(rows) > limit else None
            if not include_body:
                return self._send_bytes(200, content_type="application/json", include_body=False)
            return self._json(200, {"items": [_result(row) for row in page], "nextCursor": next_cursor})
        except api.ApiError as error:
            self._v2_error(error)

    def do_POST(self):
        try:
            route = self._content_route()
            if route is None:
                return super().do_POST()
            self._check_origin()
            parsed, kind, item, definition = route
            self._content_method(definition, "POST")
            if item or parsed.query:
                raise api.ApiError(404, "Content route not found")
            actor, token = self._actor()
            request_key = canonical_uuid(self.headers.get("Idempotency-Key", ""))
            body = self._body(max_bytes=65_536)
            self._fields(body, ("data",), ("projectId",))
            payload = _validate_data(definition, body["data"])
            if definition["scope"] == "project":
                project_id = canonical_uuid(body.get("projectId"))
                self._project_permissions().can_edit(project_id, actor, token)
            elif "projectId" in body:
                raise api.ApiError(400, "Unexpected project ID")
            else:
                project_id = None
            stamp = _now()
            store = self._records()
            body_digest = hashlib.sha256(json.dumps(body, sort_keys=True,
                                                    separators=(",", ":")).encode()).hexdigest()
            with store.transaction() as db:
                prior = db.execute("SELECT * FROM idempotency WHERE actor_id=? AND key=?",
                                   (actor, request_key)).fetchone()
                if prior:
                    if (prior["method"], prior["path"], prior["body_sha256"]) != (
                            "POST", parsed.path, body_digest):
                        raise api.ApiError(409, "Idempotency key reused")
                    result = json.loads(prior["response"])
                    content_id = result["id"]
                else:
                    self._check_record_growth(db, actor)
                    count = db.execute("SELECT COUNT(*) FROM content_records WHERE kind=? AND owner_id=? "
                                       "AND deleted_at IS NULL", (kind, actor)).fetchone()[0]
                    if count >= definition["maxPerUser"]:
                        raise api.ApiError(409, "Content count limit reached")
                    content_id = str(uuid.uuid4())
                    db.execute("INSERT INTO content_records VALUES (?,?,?,?,?,?,?,?,NULL)",
                               (content_id, kind, actor, project_id, payload,
                                definition["version"], stamp, stamp))
                    row = db.execute("SELECT * FROM content_records WHERE id=?", (content_id,)).fetchone()
                    result = _result(row)
                    db.execute("INSERT INTO idempotency VALUES (?,?,?,?,?,?,?,?)",
                               (actor, request_key, "POST", parsed.path, body_digest,
                                json.dumps(result, separators=(",", ":")), 201, stamp))
            return self._json(201, result, headers={"Location": f"/api/v2/content/{kind}/{content_id}"})
        except api.ApiError as error:
            self._v2_error(error)
        except sqlite3.IntegrityError:
            self._v2_error(api.ApiError(409, "Content conflict"))

    def do_PATCH(self):
        try:
            route = self._content_route()
            if route is None:
                return super().do_PATCH()
            self._check_origin()
            parsed, kind, item, definition = route
            self._content_method(definition, "PATCH")
            if not item or parsed.query:
                raise api.ApiError(404, "Content route not found")
            actor, token = self._actor()
            body = self._body(max_bytes=65_536)
            self._fields(body, ("data",))
            _validate_data(definition, body["data"], partial=True)
            store = self._records()
            with store.transaction() as db:
                row = db.execute("SELECT * FROM content_records WHERE id=? AND kind=? AND deleted_at IS NULL",
                                 (item, kind)).fetchone()
                if not row:
                    raise api.ApiError(404, "Content not found")
                self._content_writable(row, definition, actor, token)
                if self.headers.get("If-Match") != _etag(row):
                    raise api.ApiError(412, "Content revision changed")
                data = json.loads(row["payload"])
                data.update(body["data"])
                payload = _validate_data(definition, data)
                db.execute("UPDATE content_records SET payload=?,definition_version=?,updated_at=? WHERE id=?",
                           (payload, definition["version"], _now(), item))
                row = db.execute("SELECT * FROM content_records WHERE id=?", (item,)).fetchone()
            return self._json(200, _result(row), headers={"ETag": _etag(row)})
        except api.ApiError as error:
            self._v2_error(error)

    def do_DELETE(self):
        try:
            route = self._content_route()
            if route is None:
                return super().do_DELETE()
            self._check_origin()
            parsed, kind, item, definition = route
            self._content_method(definition, "DELETE")
            if not item or parsed.query:
                raise api.ApiError(404, "Content route not found")
            actor, token = self._actor()
            store = self._records()
            with store.transaction() as db:
                row = db.execute("SELECT * FROM content_records WHERE id=? AND kind=? AND deleted_at IS NULL",
                                 (item, kind)).fetchone()
                if not row:
                    raise api.ApiError(404, "Content not found")
                self._content_writable(row, definition, actor, token)
                if self.headers.get("If-Match") != _etag(row):
                    raise api.ApiError(412, "Content revision changed")
                db.execute("UPDATE content_records SET deleted_at=? WHERE id=?", (_now(), item))
            return self._send_bytes(204)
        except api.ApiError as error:
            self._v2_error(error)

    def do_OPTIONS(self):
        try:
            route = self._content_route()
            if route is None:
                return super().do_OPTIONS()
            self._check_origin()
            _, _, _, definition = route
            method = self.headers.get("Access-Control-Request-Method", "")
            if method not in definition["methods"] and method != "HEAD":
                raise api.ApiError(405, "Method disabled")
            self.send_response(204)
            self._security_headers()
            self.send_header("Access-Control-Allow-Methods", ", ".join(definition["methods"] + ["HEAD", "OPTIONS"]))
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Content-Length, Idempotency-Key, If-Match, If-None-Match")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except api.ApiError as error:
            self._v2_error(error)
