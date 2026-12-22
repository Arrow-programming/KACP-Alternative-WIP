"""Same-origin image upload and delivery for the single V2 API process."""

import base64
from contextlib import nullcontext
from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
import re
import sqlite3
import time
import urllib.parse
import uuid

import community as api
import v2_policy
from v2_records import configured_store
from v2_storage import WRITE_LOCK


UPLOAD_ROUTE = re.compile(r"^/api/v2/images/uploads/([0-9a-f-]{36})$")
IMAGE_ROUTE = re.compile(
    r"^/api/v2/images/(thumbnails|avatars)/([0-9a-f-]{36})/([0-9a-f-]{36}\.(?:jpg|png|webp))$"
)
LEGACY_ROUTE = re.compile(
    r"^/khan-community/(thumbnails|avatars)/([0-9a-f-]{36})/"
    r"([A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(?:jpg|jpeg|png|webp|gif))$"
)
TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAX_IMAGE_BYTES = 500_000
IMAGE_STORE = None  # Injectable for isolated tests.
TICKET_SECRET = None  # Runtime-only secret; tests may inject bytes.
PUBLIC_API_ORIGIN = None
TICKET_RECORDS = None


def image_store():
    global IMAGE_STORE
    if IMAGE_STORE is None:
        IMAGE_STORE = S3ImageStore()
    return IMAGE_STORE


def ticket_records():
    global TICKET_RECORDS
    if TICKET_RECORDS is None:
        TICKET_RECORDS = configured_store()
    return TICKET_RECORDS


def ticket_secret():
    secret = TICKET_SECRET or os.environ.get("IMAGE_UPLOAD_HMAC_KEY", "").encode("ascii")
    if len(secret) < 32:
        raise api.ApiError(503, "Image upload unavailable")
    return secret


def public_origin():
    origin = PUBLIC_API_ORIGIN or os.environ.get("PUBLIC_API_ORIGIN", "")
    if not origin.startswith("https://") and not origin.startswith("http://127.0.0.1:"):
        raise api.ApiError(503, "Image upload unavailable")
    return origin.rstrip("/")


def _ticket(payload):
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
    mac = hmac.new(ticket_secret(), raw, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(raw + mac).rstrip(b"=").decode("ascii")


def _validate_ticket(token, upload_id):
    if not token or len(token) > 1024 or not re.fullmatch(r"[A-Za-z0-9_-]+", token):
        raise api.ApiError(403, "Invalid upload ticket")
    try:
        data = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
        raw, mac = data[:-32], data[-32:]
        if not hmac.compare_digest(mac, hmac.new(ticket_secret(), raw, hashlib.sha256).digest()):
            raise ValueError("Bad ticket signature")
        payload = json.loads(raw)
        if payload["id"] != upload_id or not int(time.time()) <= payload["expires"]:
            raise ValueError("Expired or mismatched ticket")
        if payload["kind"] not in ("thumbnails", "avatars"):
            raise ValueError("Invalid image kind")
        if payload["media"] not in TYPES or not 0 < payload["size"] <= 1_000_000:
            raise ValueError("Invalid image size")
        return payload
    except (ValueError, KeyError, TypeError, UnicodeDecodeError):
        raise api.ApiError(403, "Invalid upload ticket") from None


def _valid_image(data, media):
    if media == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9")
    if media == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if media == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if media == "image/gif":
        return data.startswith((b"GIF87a", b"GIF89a"))
    return False


class S3ImageStore:
    def __init__(self):
        import boto3
        from botocore.config import Config
        credentials_path = os.path.join(os.environ["CREDENTIALS_DIRECTORY"], "s3")
        with open(credentials_path, encoding="utf-8") as handle:
            credentials = json.load(handle)
        endpoint = os.environ["SEAWEED_S3_ENDPOINT"]
        self.bucket = "khan-community"
        self.client = boto3.client(
            "s3", endpoint_url=endpoint, region_name="garage",
            aws_access_key_id=credentials["access_key"],
            aws_secret_access_key=credentials["secret_key"],
            config=Config(signature_version="s3v4", proxies={},
                          s3={"addressing_style": "path"}, connect_timeout=3,
                          read_timeout=20, retries={"max_attempts": 2}),
        )

    def put(self, key, data, media):
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data,
                               ContentType=media, ContentLength=len(data))

    def usage(self, owner):
        total = count = 0
        try:
            for kind in ("thumbnails", "avatars"):
                cursor = None
                while True:
                    request = {"Bucket": self.bucket, "Prefix": f"{kind}/{owner}/"}
                    if cursor:
                        request["ContinuationToken"] = cursor
                    response = self.client.list_objects_v2(**request)
                    for item in response.get("Contents", ()):
                        total += item["Size"]
                        count += 1
                    cursor = response.get("NextContinuationToken")
                    if not cursor:
                        break
        except Exception:
            raise api.ApiError(503, "Image storage unavailable") from None
        return total, count

    def get(self, key):
        from botocore.exceptions import ClientError
        try:
            item = self.client.get_object(Bucket=self.bucket, Key=key)
        except ClientError as exc:
            code = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
            if code == 404:
                raise api.ApiError(404, "Image not found") from exc
            raise api.ApiError(503, "Image storage unavailable") from exc
        except Exception as exc:
            raise api.ApiError(503, "Image storage unavailable") from exc
        try:
            data = item["Body"].read(1_000_001)
        finally:
            item["Body"].close()
        if len(data) > 1_000_000:
            raise api.ApiError(503, "Image storage unavailable")
        media = item.get("ContentType", "").split(";", 1)[0].lower()
        if media not in (*TYPES, "image/gif") or not _valid_image(data, media):
            raise api.ApiError(404, "Image not found")
        return data, media, item.get("ETag", '"' + hashlib.sha256(data).hexdigest() + '"')


class V2ImageMixin:
    def _image_route(self):
        parsed = urllib.parse.urlsplit(self.path)
        return parsed, IMAGE_ROUTE.fullmatch(parsed.path) or LEGACY_ROUTE.fullmatch(parsed.path)

    def _handle_get(self, include_body):
        parsed, match = self._image_route()
        if match is None:
            if parsed.path.startswith("/api/v2/images/"):
                return self._v2_error(api.ApiError(404, "Image not found"))
            return super()._handle_get(include_body)
        try:
            self._check_origin()
            if parsed.query:
                raise api.ApiError(404, "Image not found")
            kind, owner_id, file_name = match.groups()
            try:
                if str(uuid.UUID(owner_id)) != owner_id:
                    raise ValueError("Noncanonical image key")
            except ValueError:
                raise api.ApiError(404, "Image not found") from None
            data, media, etag = image_store().get(f"{kind}/{owner_id}/{file_name}")
            if self.headers.get("If-None-Match") == etag:
                return self._send_bytes(304, headers={"ETag": etag}, include_body=False)
            return self._send_bytes(200, data, content_type=media,
                                    headers={"ETag": etag}, include_body=include_body)
        except api.ApiError as error:
            self._v2_error(error)
        except (OSError, ValueError):
            self._v2_error(api.ApiError(503, "Image storage unavailable"))

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path != "/api/v2/images/uploads":
            parent = getattr(super(), "do_POST", None)
            if parent is not None:
                return parent()
            return self._v2_error(api.ApiError(404, "Endpoint not found"))
        try:
            self._check_origin()
            owner_id = self._user()
            if parsed.query:
                raise api.ApiError(400, "Unexpected query")
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                raise api.ApiError(411, "Content-Length required") from None
            if not 0 < length <= 2048:
                raise api.ApiError(413, "Upload request too large")
            try:
                request = json.loads(self.rfile.read(length))
                kind, media, size = request["kind"], request["contentType"], request["size"]
            except (ValueError, TypeError, KeyError, UnicodeDecodeError):
                raise api.ApiError(400, "Invalid upload request") from None
            max_bytes = (v2_policy.limits(owner_id)["max_image_bytes"]
                         if v2_policy.ACTIVE else MAX_IMAGE_BYTES)
            if kind not in ("thumbnails", "avatars") or not isinstance(media, str) or media not in TYPES or type(size) is not int or not 0 < size <= max_bytes:
                raise api.ApiError(400, "Invalid upload request")
            upload_id = str(uuid.uuid4())
            key = f"{kind}/{owner_id}/{upload_id}.{TYPES[media]}"
            expires = int(time.time()) + 60
            token = _ticket({"id": upload_id, "kind": kind, "owner": owner_id,
                             "media": media, "size": size, "expires": expires})
            origin = public_origin()
            public_url = f"{origin}/api/v2/images/{key}"
            return self._json(200, {
                "uploadUrl": f"{origin}/api/v2/images/uploads/{upload_id}?ticket={token}",
                "key": key, "publicUrl": public_url,
                "expiresAt": datetime.fromtimestamp(expires, timezone.utc).isoformat(),
            })
        except api.ApiError as error:
            self._v2_error(error)

    def do_PUT(self):
        parsed = urllib.parse.urlsplit(self.path)
        match = UPLOAD_ROUTE.fullmatch(parsed.path)
        if match is None:
            return super().do_PUT()
        try:
            self._check_origin()
            pairs = urllib.parse.parse_qs(parsed.query, strict_parsing=True)
            if set(pairs) != {"ticket"} or len(pairs["ticket"]) != 1:
                raise api.ApiError(403, "Invalid upload ticket")
            payload = _validate_ticket(pairs["ticket"][0], match.group(1))
            if v2_policy.ACTIVE and payload["size"] > v2_policy.limits(payload["owner"])["max_image_bytes"]:
                raise api.ApiError(413, "Image exceeds size limit")
            if self.headers.get("Content-Type", "").split(";", 1)[0].lower() != payload["media"]:
                raise api.ApiError(400, "Image content type mismatch")
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                raise api.ApiError(411, "Content-Length required") from None
            if length != payload["size"]:
                raise api.ApiError(400, "Image size mismatch")
            data = self.rfile.read(length)
            if len(data) != length or not _valid_image(data, payload["media"]):
                raise api.ApiError(400, "Invalid image")
            key = f'{payload["kind"]}/{payload["owner"]}/{payload["id"]}.{TYPES[payload["media"]]}'
            with WRITE_LOCK, (v2_policy.ACTIVE.write_guard() if v2_policy.ACTIVE else nullcontext()):
                if v2_policy.ACTIVE:
                    limits = v2_policy.limits(payload["owner"])
                    if length > limits["max_image_bytes"]:
                        raise api.ApiError(413, "Image exceeds size limit")
                    object_bytes, object_count = api.STORAGE.usage(payload["owner"])
                    image_bytes, image_count = v2_policy.image_usage(payload["owner"])
                    if object_bytes + image_bytes + length > limits["quota_bytes"]:
                        raise api.ApiError(413, "User storage quota exceeded")
                    if object_count + image_count >= limits["max_objects"]:
                        raise api.ApiError(409, "Object count limit reached")
                try:
                    with ticket_records().transaction() as db:
                        db.execute("DELETE FROM used_image_tickets WHERE expires_at < ?", (int(time.time()),))
                        db.execute("INSERT INTO used_image_tickets VALUES (?,?)",
                                   (payload["id"], payload["expires"]))
                except sqlite3.IntegrityError:
                    raise api.ApiError(409, "Upload ticket already used") from None
                except sqlite3.Error:
                    raise api.ApiError(503, "Image upload unavailable") from None
                try:
                    image_store().put(key, data, payload["media"])
                except Exception:
                    try:
                        with ticket_records().transaction() as db:
                            db.execute("DELETE FROM used_image_tickets WHERE upload_id=?", (payload["id"],))
                    except sqlite3.Error:
                        pass
                    raise api.ApiError(503, "Image storage unavailable") from None
            return self._json(200, {"key": key,
                                    "publicUrl": f"{public_origin()}/api/v2/images/{key}"})
        except api.ApiError as error:
            self._v2_error(error)
        except ValueError:
            self._v2_error(api.ApiError(403, "Invalid upload ticket"))

    def do_OPTIONS(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path != "/api/v2/images/uploads" and not UPLOAD_ROUTE.fullmatch(parsed.path) and not IMAGE_ROUTE.fullmatch(parsed.path):
            return super().do_OPTIONS()
        try:
            self._check_origin()
            method = self.headers.get("Access-Control-Request-Method", "")
            if method not in {"GET", "HEAD", "POST", "PUT"}:
                raise api.ApiError(405, "Method not allowed")
            self.send_response(204)
            self._security_headers()
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, PUT, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Content-Length, If-None-Match")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except api.ApiError as error:
            self._v2_error(error)
