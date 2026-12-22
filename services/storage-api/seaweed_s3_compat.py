"""CloverCode S3 gateway for SeaweedFS.

Only the historical browser PUT with a signed empty-body CRC needs adaptation.
Other S3 requests retain their original Host and signature when forwarded.
Anonymous image reads are limited to the public image prefixes.
"""

import datetime as dt
from contextlib import nullcontext, closing
import email.utils
import hmac
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import sqlite3
import sys
import uuid
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from v2_policy import PolicyStore

import boto3
from botocore.auth import S3SigV4QueryAuth
from botocore.awsrequest import AWSRequest
from botocore.config import Config
from botocore.credentials import Credentials
from botocore.exceptions import ClientError


HOST = os.environ["PUBLIC_S3_HOST"]
BACKEND_HOST = os.environ["SEAWEED_S3_HOST"]
BACKEND_PORT = int(os.environ.get("SEAWEED_S3_PORT", "18333"))
LISTEN_PORT = int(os.environ.get("LISTEN_PORT", "18746"))
BUCKET = "khan-community"
REGION = "garage"
ORIGINS = frozenset(("https://clovercode.org", "https://www.clovercode.org",
                     "https://arrow-programming.github.io"))
MAX_BODY = 10_000_000
MAX_IMAGE = 1_000_000
HOP_HEADERS = frozenset(("connection", "keep-alive", "proxy-authenticate",
                         "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"))

with open(os.path.join(os.environ["CREDENTIALS_DIRECTORY"], "s3"), encoding="utf-8") as handle:
    secret = json.load(handle)
KEY = secret["access_key"]
SECRET = secret["secret_key"]
S3 = boto3.client(
    "s3", endpoint_url=f"http://{BACKEND_HOST}:{BACKEND_PORT}", region_name=REGION,
    aws_access_key_id=KEY, aws_secret_access_key=SECRET,
    config=Config(signature_version="s3v4", proxies={}, s3={"addressing_style": "path"},
                  connect_timeout=3, read_timeout=20, retries={"max_attempts": 2}),
)
POLICY_PATH = os.environ.get("V2_POLICY_DB", "")
POLICY = PolicyStore(POLICY_PATH) if POLICY_PATH else None


def image_usage(owner):
    total = count = 0
    for kind in ("thumbnails", "avatars"):
        cursor = None
        while True:
            request = {"Bucket": BUCKET, "Prefix": f"{kind}/{owner}/"}
            if cursor:
                request["ContinuationToken"] = cursor
            page = S3.list_objects_v2(**request)
            for item in page.get("Contents", ()):
                total += item["Size"]
                count += 1
            cursor = page.get("NextContinuationToken")
            if not cursor:
                break
    return total, count


def check_image_write(key, size):
    """Run while holding POLICY.write_guard(), before forwarding a signed PUT."""
    if POLICY is None:
        return
    parts = key.split("/")
    if len(parts) != 3:
        raise ValueError("Noncanonical image key")
    owner = str(uuid.UUID(parts[1]))
    if owner != parts[1] or not POLICY.method_allowed("images", "PUT"):
        raise ValueError("Image upload disabled")
    limits = POLICY.effective(owner)
    if not 0 < size <= limits["max_image_bytes"]:
        raise OverflowError("Image exceeds size limit")
    with closing(sqlite3.connect(f"file:{Path(POLICY_PATH).with_name('index.sqlite')}?mode=ro",
                                 uri=True, timeout=15)) as db:
        private_bytes, private_count = db.execute(
            "SELECT COALESCE(SUM(size),0),COUNT(*) FROM files WHERE owner=?", (owner,)).fetchone()
    public_bytes, public_count = image_usage(owner)
    try:
        old = S3.head_object(Bucket=BUCKET, Key=key)
        previous_size, created = old["ContentLength"], False
    except ClientError as exc:
        if exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode") != 404:
            raise
        previous_size, created = 0, True
    used = private_bytes + public_bytes
    if used + size - previous_size > limits["quota_bytes"] and size > previous_size:
        raise OverflowError("User storage quota exceeded")
    if created and private_count + public_count >= limits["max_objects"]:
        raise OverflowError("Object count limit reached")


def image_key(path):
    prefix = f"/{BUCKET}/"
    if not path.startswith(prefix):
        return None
    key = path[len(prefix):]
    if not key.startswith(("thumbnails/", "avatars/")):
        return None
    if (not key or len(key) > 512 or "%" in key or "\\" in key or "//" in key
            or any(part in ("", ".", "..") for part in key.split("/"))):
        return None
    if not key.lower().endswith((".jpg", ".jpeg", ".png", ".webp", ".gif")):
        return None
    return key


def valid_legacy_signature(url, host):
    """Verify the old AWS SDK v3 query signature before adapting its checksum."""
    parsed = urlsplit(url)
    pairs = parse_qsl(parsed.query, keep_blank_values=True)
    params = dict(pairs)
    if len(params) != len(pairs) or host != HOST:
        return False
    if params.get("X-Amz-Algorithm") != "AWS4-HMAC-SHA256":
        return False
    if params.get("X-Amz-SignedHeaders") != "host":
        return False
    if params.get("X-Amz-Content-Sha256") != "UNSIGNED-PAYLOAD":
        return False
    if params.get("x-amz-checksum-crc32") != "AAAAAA==":
        return False
    if params.get("x-amz-sdk-checksum-algorithm") != "CRC32":
        return False
    if params.get("x-id") != "PutObject":
        return False
    try:
        credential = params["X-Amz-Credential"].split("/")
        if credential != [KEY, params["X-Amz-Date"][:8], REGION, "s3", "aws4_request"]:
            return False
        issued = dt.datetime.strptime(params["X-Amz-Date"], "%Y%m%dT%H%M%SZ").replace(tzinfo=dt.timezone.utc)
        expires = int(params["X-Amz-Expires"])
        if not 1 <= expires <= 900:
            return False
        now = dt.datetime.now(dt.timezone.utc)
        if now < issued - dt.timedelta(minutes=5) or now > issued + dt.timedelta(seconds=expires):
            return False
        supplied = params["X-Amz-Signature"]
        if len(supplied) != 64:
            return False
        int(supplied, 16)
        unsigned_query = urlencode([(key, value) for key, value in pairs if key != "X-Amz-Signature"])
        unsigned_url = urlunsplit(("https", host, parsed.path, unsigned_query, ""))
        request = AWSRequest(method="PUT", url=unsigned_url, headers={"Host": host})
        request.context["timestamp"] = params["X-Amz-Date"]
        signer = S3SigV4QueryAuth(Credentials(KEY, SECRET), "s3", REGION, expires=expires)
        expected = signer.signature(signer.string_to_sign(request, signer.canonical_request(request)), request)
        return hmac.compare_digest(supplied, expected)
    except (KeyError, ValueError, TypeError):
        return False


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, _fmt, *_args):
        pass  # Presigned URLs are credentials; never log them.

    def cors(self):
        origin = self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, PUT, DELETE, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "authorization, content-type, content-md5, cache-control, if-match, if-none-match, range, x-amz-content-sha256, x-amz-checksum-crc32, x-amz-sdk-checksum-algorithm, x-amz-date")
            self.send_header("Access-Control-Expose-Headers", "ETag, Content-Length, Last-Modified")

    def reply(self, code, body=b"", headers=None):
        self.send_response(code)
        for name, value in (headers or {}).items():
            self.send_header(name, str(value))
        self.cors()
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def handle_image(self, key):
        try:
            obj = S3.get_object(Bucket=BUCKET, Key=key)
            media = (obj.get("ContentType") or "").split(";", 1)[0].lower()
            if media not in ("image/jpeg", "image/png", "image/webp", "image/gif"):
                obj["Body"].close()
                self.reply(404)
                return
            data = obj["Body"].read(MAX_IMAGE + 1)
            obj["Body"].close()
            if len(data) > MAX_IMAGE:
                self.reply(502)
                return
            headers = {"Content-Type": media,
                       "ETag": obj["ETag"], "Cache-Control": "public, max-age=86400",
                       "Last-Modified": email.utils.format_datetime(obj["LastModified"])}
            self.reply(200, data, headers)
        except ClientError as exc:
            code = exc.response["ResponseMetadata"]["HTTPStatusCode"]
            self.reply(404 if code == 404 else 502)

    def forward(self, body=b""):
        conn = http.client.HTTPConnection(BACKEND_HOST, BACKEND_PORT, timeout=30)
        try:
            headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP_HEADERS}
            headers["Host"] = HOST
            conn.request(self.command, self.path, body, headers)
            response = conn.getresponse()
            data = response.read(MAX_BODY + 1)
            if len(data) > MAX_BODY:
                self.reply(502)
                return
            outgoing = {k: v for k, v in response.getheaders()
                        if k.lower() not in HOP_HEADERS and k.lower() not in ("content-length", "access-control-allow-origin")}
            self.reply(response.status, data, outgoing)
        except (OSError, http.client.HTTPException):
            self.reply(502)
        finally:
            conn.close()

    def checked_image_put(self, key, size, action):
        try:
            with (POLICY.write_guard() if POLICY else nullcontext()):
                check_image_write(key, size)
                action()
        except ValueError:
            self.reply(403)
        except OverflowError:
            self.reply(413)
        except (ClientError, sqlite3.Error, OSError):
            self.reply(502)

    def dispatch(self):
        # Close after each request so a rejected body cannot become another request.
        self.close_connection = True
        if self.headers.get("Host") != HOST:
            self.reply(403)
            return
        if self.headers.get("Transfer-Encoding"):
            self.reply(411)
            return
        parsed = urlsplit(self.path)
        if parsed.path != f"/{BUCKET}" and not parsed.path.startswith(f"/{BUCKET}/"):
            self.reply(404)
            return
        key = image_key(parsed.path)
        if (POLICY and key and self.command in ("GET", "HEAD", "PUT", "DELETE")
                and not POLICY.method_allowed("images", self.command)):
            self.reply(405)
            return
        if self.command in ("GET", "HEAD") and key and not parsed.query:
            self.handle_image(key)
            return
        if self.command == "OPTIONS":
            if self.headers.get("Origin") not in ORIGINS:
                self.reply(403)
            else:
                self.reply(204)
            return
        query = dict(parse_qsl(parsed.query, keep_blank_values=True))
        if self.command == "PUT" and key and query.get("x-amz-checksum-crc32") == "AAAAAA==":
            if not valid_legacy_signature(self.path, HOST):
                self.reply(403)
                return
            try:
                size = int(self.headers["Content-Length"])
            except (KeyError, ValueError):
                self.reply(411)
                return
            if not 0 < size <= MAX_IMAGE:
                self.reply(413)
                return
            body = self.rfile.read(size)
            if len(body) != size:
                self.reply(400)
                return
            media = self.headers.get("Content-Type", "").split(";", 1)[0].lower()
            if media not in ("image/jpeg", "image/png", "image/webp", "image/gif"):
                self.reply(415)
                return
            def upload():
                result = S3.put_object(Bucket=BUCKET, Key=key, Body=body, ContentType=media)
                self.reply(200, headers={"ETag": result["ETag"]})
            self.checked_image_put(key, size, upload)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.reply(400)
            return
        if self.command in ("PUT", "DELETE") and parsed.path.startswith(f"/{BUCKET}/"):
            if key is None:
                self.reply(403)
                return
            if self.command == "PUT":
                media = self.headers.get("Content-Type", "").split(";", 1)[0].lower()
                if size > MAX_IMAGE or media not in ("image/jpeg", "image/png", "image/webp", "image/gif"):
                    self.reply(415)
                    return
        if size < 0 or size > MAX_BODY:
            self.reply(413)
            return
        if POLICY and self.command == "POST":
            self.reply(405)
            return
        body = self.rfile.read(size) if size else b""
        if POLICY and self.command == "PUT" and key:
            self.checked_image_put(key, size, lambda: self.forward(body))
        else:
            self.forward(body)

    do_GET = dispatch
    do_HEAD = dispatch
    do_PUT = dispatch
    do_POST = dispatch
    do_DELETE = dispatch
    do_OPTIONS = dispatch


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", LISTEN_PORT), Handler).serve_forever()
