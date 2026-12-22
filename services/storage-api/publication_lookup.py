"""Read-only published-project lookup for the storage gateway."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, urlsplit
from urllib.request import ProxyHandler, Request, build_opener
from uuid import UUID


SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
LISTEN_HOST = os.environ["LISTEN_HOST"]
LISTEN_PORT = int(os.environ.get("LISTEN_PORT", "18749"))
ALLOWED_CLIENT_IP = os.environ["ALLOWED_CLIENT_IP"]
PROXY_PREFIX = "/v1/supabase"
CATALOG_SELECT = "id,title,created_at,vote_count,tags,thumbnail:code->>thumbnail,profiles(id,username,project_moderators(role))"
READ_SELECTS = {
    "projects": {"id,author_id,is_published,vote_count", CATALOG_SELECT},
    "project_contributors": {"user_id"},
    "project_comments": {"id,project_id,author_id,category"},
    "project_votes": {"project_id"},
    "profile_subscriptions": {"profile_id"},
    "profiles": {"id", "id,username"},
}
POST_PATHS = frozenset(("rpc/get_profile_subscription", "rpc/is_project_moderator",
                        "project_contributors"))


def proxy_target(method, path, query, body):
    relative = path.removeprefix(PROXY_PREFIX + "/rest/v1/")
    if relative == path or "/" in relative and relative not in POST_PATHS:
        raise ValueError("Unsupported lookup")
    if method == "GET":
        if relative not in READ_SELECTS or not query or len(query) > 4096 or body:
            raise ValueError("Unsupported lookup")
        params = parse_qs(query, strict_parsing=True)
        if (any(len(values) != 1 for values in params.values()) or
                params.get("select", [None])[0] not in READ_SELECTS[relative] or
                set(params) - {"select", "id", "project_id", "user_id", "subscriber_id",
                               "username", "is_published", "order", "limit", "offset"}):
            raise ValueError("Unsupported lookup")
        limit = int(params.get("limit", ["1"])[0])
        offset = int(params.get("offset", ["0"])[0])
        if not 1 <= limit <= 200 or not 0 <= offset <= 100_000:
            raise ValueError("Unsupported lookup")
        if any(len(value[0]) > 512 for value in params.values()):
            raise ValueError("Unsupported lookup")
        return f"{SUPABASE_URL}/rest/v1/{relative}?{query}"
    if method != "POST" or relative not in POST_PATHS or query or len(body) > 512:
        raise ValueError("Unsupported lookup")
    payload = json.loads(body)
    if relative == "rpc/get_profile_subscription":
        if set(payload) != {"profile_id"}:
            raise ValueError("Unsupported lookup")
        UUID(payload["profile_id"])
    elif relative == "rpc/is_project_moderator":
        if payload != {}:
            raise ValueError("Unsupported lookup")
    else:
        if set(payload) != {"project_id", "user_id"}:
            raise ValueError("Unsupported lookup")
        UUID(payload["project_id"])
        UUID(payload["user_id"])
    return f"{SUPABASE_URL}/rest/v1/{relative}"


def published_author(project_id):
    query = f"id=eq.{quote(project_id)}&is_published=eq.true&select=author_id&limit=1"
    request = Request(
        f"{SUPABASE_URL}/rest/v1/projects?{query}",
        headers={
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Authorization": f"Bearer {SUPABASE_PUBLISHABLE_KEY}",
            "Accept": "application/json",
        },
    )
    with build_opener(ProxyHandler({})).open(request, timeout=5) as response:
        payload = response.read(1025)
    if len(payload) > 1024:
        raise ValueError("Publication response too large")
    result = json.loads(payload)
    if not isinstance(result, list) or len(result) > 1:
        raise ValueError("Unexpected publication response")
    if not result:
        return None
    return str(UUID(result[0]["author_id"]))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def do_GET(self):
        if self.client_address[0] not in (ALLOWED_CLIENT_IP, "127.0.0.1"):
            self.send_error(403)
            return
        path = urlsplit(self.path)
        if path.path.startswith(PROXY_PREFIX + "/"):
            self.proxy("GET", path, b"")
            return
        if path.query:
            self.send_error(404)
            return
        if path.path == "/healthz":
            self.respond(200, {"status": "ok"})
            return
        parts = path.path.split("/")
        if len(parts) != 4 or parts[1:3] != ["v1", "published"]:
            self.send_error(404)
            return
        try:
            project_id = str(UUID(parts[3]))
            if parts[3] != project_id:
                raise ValueError("Noncanonical UUID")
        except ValueError:
            self.send_error(404)
            return
        try:
            author = published_author(project_id)
        except (HTTPError, URLError, ValueError, KeyError, TypeError, OSError):
            self.respond(503, {"error": "Publication lookup unavailable"})
            return
        if author is None:
            self.respond(404, {"error": "Project code not found"})
            return
        self.respond(200, {"author_id": author})

    def do_POST(self):
        if self.client_address[0] not in (ALLOWED_CLIENT_IP, "127.0.0.1"):
            self.send_error(403)
            return
        path = urlsplit(self.path)
        if not path.path.startswith(PROXY_PREFIX + "/"):
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
            if self.headers.get("Transfer-Encoding") or not 0 <= length <= 512:
                raise ValueError("Invalid body")
            body = self.rfile.read(length)
            if len(body) != length:
                raise ValueError("Incomplete body")
        except (ValueError, TypeError):
            self.send_error(400)
            return
        self.proxy("POST", path, body)

    def proxy(self, method, path, body):
        try:
            target = proxy_target(method, path.path, path.query, body)
            authorization = self.headers.get("Authorization", "")
            if authorization and (not authorization.startswith("Bearer ") or
                                  len(authorization) > 4096):
                raise ValueError("Invalid authorization")
            headers = {"apikey": SUPABASE_PUBLISHABLE_KEY,
                       "Authorization": authorization or "Bearer " + SUPABASE_PUBLISHABLE_KEY,
                       "Accept": "application/json"}
            if method == "POST":
                headers["Content-Type"] = "application/json"
                if path.path.endswith("/project_contributors"):
                    headers["Prefer"] = "resolution=ignore-duplicates"
            request = Request(target, data=body if method == "POST" else None,
                              method=method, headers=headers)
            with build_opener(ProxyHandler({})).open(request, timeout=8) as response:
                payload = response.read(2_000_001)
                if len(payload) > 2_000_000:
                    raise ValueError("Lookup response too large")
                status = response.status
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            if payload:
                self.wfile.write(payload)
        except (ValueError, TypeError, KeyError):
            self.send_error(400)
        except HTTPError as error:
            self.send_error(error.code)
        except (URLError, OSError):
            self.send_error(503)

    def respond(self, status, data):
        body = json.dumps(data, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    if not SUPABASE_URL.startswith("https://"):
        raise SystemExit("SUPABASE_URL must use HTTPS")
    ThreadingHTTPServer((LISTEN_HOST, LISTEN_PORT), Handler).serve_forever()
