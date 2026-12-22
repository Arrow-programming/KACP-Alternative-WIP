"""Read-only published-project lookup for the storage gateway."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import ProxyHandler, Request, build_opener
from uuid import UUID


SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.environ["SUPABASE_PUBLISHABLE_KEY"]
LISTEN_HOST = os.environ["LISTEN_HOST"]
LISTEN_PORT = int(os.environ.get("LISTEN_PORT", "18749"))
ALLOWED_CLIENT_IP = os.environ["ALLOWED_CLIENT_IP"]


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
