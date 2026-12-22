"""Live V2 limits and route controls. No web endpoint can edit this database."""

import argparse
from contextlib import closing, contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sqlite3
import urllib.parse
import uuid


LIMITS = {
    "quota_bytes": (1, 1_000_000_000_000),
    "max_objects": (1, 1_000_000),
    "max_object_bytes": (1, 100_000_000),
    "max_image_bytes": (1, 1_000_000),
    "max_records": (1, 1_000_000),
    "max_record_bytes": (1, 65_536),
}
DEFAULTS = {
    "quota_bytes": int(os.environ.get("USER_QUOTA_BYTES", "10000000")),
    "max_objects": int(os.environ.get("MAX_OBJECTS_PER_USER", "4096")),
    "max_object_bytes": int(os.environ.get("MAX_OBJECT_BYTES", "10000000")),
    "max_image_bytes": 500_000,
    "max_records": 10_000,
    "max_record_bytes": 8_192,
}
ACTIVE = None  # Set by the V2 runner; V1 retains its existing startup limits.
SIMPLE_NAME = re.compile(r"[a-z][a-z0-9_-]{0,47}\Z")
FIELD_NAME = re.compile(r"[A-Za-z][A-Za-z0-9_]{0,47}\Z")
SCHEMA = """
CREATE TABLE IF NOT EXISTS settings(
  scope TEXT NOT NULL, name TEXT NOT NULL, value INTEGER NOT NULL,
  PRIMARY KEY(scope,name));
CREATE TABLE IF NOT EXISTS methods(
  resource TEXT NOT NULL, method TEXT NOT NULL, enabled INTEGER NOT NULL
    CHECK(enabled IN (0,1)), PRIMARY KEY(resource,method));
CREATE TABLE IF NOT EXISTS content_kinds(
  kind TEXT PRIMARY KEY, definition TEXT NOT NULL, version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, operation TEXT NOT NULL,
  subject TEXT NOT NULL, before_value TEXT, after_value TEXT NOT NULL);
"""


def _scope(value):
    if value == "global":
        return value
    if not value.startswith("user:"):
        raise ValueError("Scope must be global or user:<UUID>")
    user = str(uuid.UUID(value[5:]))
    if value != "user:" + user:
        raise ValueError("Use a canonical user UUID")
    return value


def _limit(name, value):
    if name not in LIMITS:
        raise ValueError("Unknown limit")
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("Limit must be an integer")
    low, high = LIMITS[name]
    if not low <= value <= high:
        raise ValueError(f"{name} must be between {low} and {high}")
    return value


def validate_definition(value):
    if not isinstance(value, dict) or set(value) != {
            "scope", "public", "fields", "maxBytes", "maxPerUser", "methods"}:
        raise ValueError("Invalid content definition")
    if value["scope"] not in ("user", "project") or type(value["public"]) is not bool:
        raise ValueError("Invalid content scope or visibility")
    if not isinstance(value["fields"], dict) or not 1 <= len(value["fields"]) <= 32:
        raise ValueError("Content needs 1–32 fields")
    for name, rule in value["fields"].items():
        if not isinstance(name, str) or not FIELD_NAME.fullmatch(name):
            raise ValueError("Invalid field name")
        if not isinstance(rule, dict) or set(rule) != {"type", "required", "maxLength"}:
            raise ValueError("Invalid field rule")
        if rule["type"] not in ("string", "integer", "boolean") or type(rule["required"]) is not bool:
            raise ValueError("Invalid field type")
        if rule["type"] == "string":
            if type(rule["maxLength"]) is not int or not 1 <= rule["maxLength"] <= 16_384:
                raise ValueError("Invalid string length")
        elif rule["maxLength"] is not None:
            raise ValueError("Only strings have maxLength")
    for key, ceiling in (("maxBytes", 65_536), ("maxPerUser", 1_000_000)):
        if type(value[key]) is not int or not 1 <= value[key] <= ceiling:
            raise ValueError("Invalid content limit")
    methods = value["methods"]
    if (not isinstance(methods, list) or any(not isinstance(item, str) for item in methods) or
            len(methods) != len(set(methods)) or
            not set(methods) <= {"GET", "POST", "PATCH", "DELETE"} or "GET" not in methods):
        raise ValueError("Invalid content methods")
    return value


class PolicyStore:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._db() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(SCHEMA)
            for name, value in DEFAULTS.items():
                db.execute("INSERT OR IGNORE INTO settings VALUES ('global',?,?)",
                           (name, _limit(name, value)))
            db.commit()
        os.chmod(self.path, 0o600)

    def _db(self):
        # A new connection sees operator changes on the very next request.
        db = sqlite3.connect(self.path, timeout=15)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA busy_timeout=15000")
        return closing(db)

    @contextmanager
    def write_guard(self):
        """Serialize quota checks and writes across API and S3 gateway processes."""
        with self._db() as db:
            db.execute("BEGIN IMMEDIATE")
            try:
                yield
            finally:
                db.rollback()

    def effective(self, user_id=None):
        scope = "user:" + str(uuid.UUID(user_id)) if user_id else None
        with self._db() as db:
            result = dict(DEFAULTS)
            for row in db.execute("SELECT scope,name,value FROM settings WHERE scope='global' OR scope=?",
                                  (scope,)):
                if row["scope"] == "global":
                    result[row["name"]] = row["value"]
            if scope:
                for row in db.execute("SELECT name,value FROM settings WHERE scope=?", (scope,)):
                    result[row["name"]] = row["value"]
            return result

    def method_allowed(self, resource, method):
        if not SIMPLE_NAME.fullmatch(resource) or method not in ("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"):
            raise ValueError("Invalid resource or method")
        with self._db() as db:
            row = db.execute("SELECT enabled FROM methods WHERE resource=? AND method=?",
                             (resource, method)).fetchone()
        return bool(row["enabled"]) if row else True

    def set_limit(self, scope, name, value):
        scope, value = _scope(scope), _limit(name, value)
        with self._db() as db:
            old = db.execute("SELECT value FROM settings WHERE scope=? AND name=?", (scope, name)).fetchone()
            db.execute("INSERT INTO settings VALUES (?,?,?) ON CONFLICT(scope,name) "
                       "DO UPDATE SET value=excluded.value", (scope, name, value))
            self._audit(db, "set_limit", scope + ":" + name,
                        str(old["value"]) if old else None, str(value))
            db.commit()

    def clear_limit(self, scope, name):
        scope = _scope(scope)
        if scope == "global" or name not in LIMITS:
            raise ValueError("Only user overrides can be cleared")
        with self._db() as db:
            old = db.execute("SELECT value FROM settings WHERE scope=? AND name=?", (scope, name)).fetchone()
            db.execute("DELETE FROM settings WHERE scope=? AND name=?", (scope, name))
            self._audit(db, "clear_limit", scope + ":" + name,
                        str(old["value"]) if old else None, "inherited")
            db.commit()

    def set_method(self, resource, method, enabled):
        resource, method = resource.lower(), method.upper()
        if not SIMPLE_NAME.fullmatch(resource) or method not in ("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"):
            raise ValueError("Invalid resource or method")
        with self._db() as db:
            old = db.execute("SELECT enabled FROM methods WHERE resource=? AND method=?",
                             (resource, method)).fetchone()
            db.execute("INSERT INTO methods VALUES (?,?,?) ON CONFLICT(resource,method) "
                       "DO UPDATE SET enabled=excluded.enabled", (resource, method, int(enabled)))
            self._audit(db, "set_method", resource + ":" + method,
                        str(old["enabled"]) if old else None, str(int(enabled)))
            db.commit()

    def content_kind(self, kind):
        if not SIMPLE_NAME.fullmatch(kind):
            return None
        with self._db() as db:
            row = db.execute("SELECT definition,version FROM content_kinds WHERE kind=?",
                             (kind,)).fetchone()
        if row is None:
            return None
        result = json.loads(row["definition"])
        result["version"] = row["version"]
        return result

    def set_content_kind(self, kind, definition):
        if not SIMPLE_NAME.fullmatch(kind):
            raise ValueError("Invalid content kind")
        validate_definition(definition)
        encoded = json.dumps(definition, sort_keys=True, separators=(",", ":"))
        with self._db() as db:
            old = db.execute("SELECT definition,version FROM content_kinds WHERE kind=?",
                             (kind,)).fetchone()
            if old:
                previous = json.loads(old["definition"])
                if (previous["scope"] != definition["scope"] or
                        previous["public"] != definition["public"]):
                    raise ValueError("Scope and visibility cannot change for an existing kind")
                for name, rule in previous["fields"].items():
                    if definition["fields"].get(name) != rule:
                        raise ValueError("Existing field rules cannot change")
                for name, rule in definition["fields"].items():
                    if name not in previous["fields"] and rule["required"]:
                        raise ValueError("New fields must be optional")
            version = old["version"] + 1 if old else 1
            db.execute("INSERT INTO content_kinds VALUES (?,?,?) ON CONFLICT(kind) "
                       "DO UPDATE SET definition=excluded.definition,version=excluded.version",
                       (kind, encoded, version))
            self._audit(db, "set_content_kind", kind,
                        old["definition"] if old else None, encoded)
            db.commit()

    @staticmethod
    def _audit(db, operation, subject, before, after):
        db.execute("INSERT INTO audit(at,operation,subject,before_value,after_value) VALUES (?,?,?,?,?)",
                   (datetime.now(timezone.utc).isoformat(), operation, subject, before, after))


def configured_policy():
    return PolicyStore(Path(os.environ["BRIDGE_HOME"]) / "policy.sqlite")


def limits(user_id=None):
    return ACTIVE.effective(user_id) if ACTIVE else DEFAULTS


def image_usage(user_id):
    if ACTIVE is None:
        return 0, 0
    from v2_images import image_store
    return image_store().usage(user_id)


class V2PolicyMixin:
    """Apply operator method switches before any V1 or V2 route handler."""

    def _policy_resource(self):
        path = urllib.parse.urlsplit(self.path).path
        if path.startswith(("/api/v1/storage/", "/api/v2/storage/")):
            return "storage", None
        if path.startswith(("/api/v2/images/", "/khan-community/thumbnails/",
                            "/khan-community/avatars/")):
            return "images", None
        if path.startswith("/api/v2/projects/") and path.endswith("/code"):
            return "code", None
        if path.startswith("/api/v2/content/"):
            return "content", None
        if path.startswith("/api/v2/"):
            route, _, _ = self._social_route()
            return "social", route
        return None, None

    def _policy_gate(self, method):
        if ACTIVE is None:
            return True
        resource, detail = self._policy_resource()
        if resource and (not ACTIVE.method_allowed(resource, method) or
                         (detail and not ACTIVE.method_allowed(detail, method))):
            import community as api
            error = api.ApiError(405, "Method disabled")
            if urllib.parse.urlsplit(self.path).path.startswith("/api/v1/"):
                self._error(error)
            else:
                self._v2_error(error)
            return False
        return True

    def _handle_get(self, include_body):
        parsed = urllib.parse.urlsplit(self.path)
        if (ACTIVE and include_body and not parsed.query and
                parsed.path == "/api/v1/storage/quota"):
            import community as api
            try:
                self._check_origin()
                user = self._user()
                used, count = api.STORAGE.usage(user)
                image_bytes, image_count = image_usage(user)
                used += image_bytes
                count += image_count
                effective = limits(user)
                return self._json(200, {
                    "quotaBytes": effective["quota_bytes"], "usedBytes": used,
                    "remainingBytes": max(0, effective["quota_bytes"] - used),
                    "objectCount": count, "maxObjects": effective["max_objects"],
                })
            except api.ApiError as error:
                return self._error(error)
        return super()._handle_get(include_body)

    def do_GET(self):
        if self._policy_gate("GET"):
            return super().do_GET()

    def do_HEAD(self):
        if self._policy_gate("HEAD"):
            return super().do_HEAD()

    def do_POST(self):
        if self._policy_gate("POST"):
            return super().do_POST()

    def do_PUT(self):
        if self._policy_gate("PUT"):
            return super().do_PUT()

    def do_PATCH(self):
        if self._policy_gate("PATCH"):
            return super().do_PATCH()

    def do_DELETE(self):
        if self._policy_gate("DELETE"):
            return super().do_DELETE()

    def do_OPTIONS(self):
        requested = self.headers.get("Access-Control-Request-Method", "")
        if requested in ("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE") and not self._policy_gate(requested):
            return
        return super().do_OPTIONS()


def main():
    parser = argparse.ArgumentParser(description="Change V2 policy without restarting the API")
    parser.add_argument("--db", required=True, help="Path to V2 policy.sqlite")
    sub = parser.add_subparsers(dest="command", required=True)
    show = sub.add_parser("show")
    show.add_argument("--user")
    set_limit = sub.add_parser("set-limit")
    set_limit.add_argument("scope")
    set_limit.add_argument("name", choices=LIMITS)
    set_limit.add_argument("value", type=int)
    clear = sub.add_parser("clear-limit")
    clear.add_argument("scope")
    clear.add_argument("name", choices=LIMITS)
    method = sub.add_parser("set-method")
    method.add_argument("resource")
    method.add_argument("method")
    method.add_argument("state", choices=("on", "off"))
    kind = sub.add_parser("set-kind")
    kind.add_argument("kind")
    kind.add_argument("definition_file")
    show_kind = sub.add_parser("show-kind")
    show_kind.add_argument("kind")
    args = parser.parse_args()
    if not Path(args.db).is_file():
        parser.error("Policy database does not exist; start V2 once to initialize it")
    store = PolicyStore(args.db)
    if args.command == "show":
        print(json.dumps(store.effective(args.user), indent=2, sort_keys=True))
    elif args.command == "set-limit":
        store.set_limit(args.scope, args.name, args.value)
    elif args.command == "clear-limit":
        store.clear_limit(args.scope, args.name)
    elif args.command == "set-method":
        store.set_method(args.resource, args.method, args.state == "on")
    elif args.command == "set-kind":
        store.set_content_kind(args.kind, json.loads(Path(args.definition_file).read_text()))
    elif args.command == "show-kind":
        print(json.dumps(store.content_kind(args.kind), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
