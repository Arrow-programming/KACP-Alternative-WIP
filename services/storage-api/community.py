#!/usr/bin/env python3
"""Small authenticated per-user storage API for the KACP community app.

The service intentionally uses only Python's standard library. Supabase access
tokens are verified locally against the project's public ES256 key, and files
are placed beneath a directory derived exclusively from the verified `sub`
claim. The client never supplies a user ID.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import http.client
import json
import logging
import os
import re
import secrets
import shutil
import tempfile
import threading
import time
import urllib.parse
import uuid
from dataclasses import dataclass
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any


LOG = logging.getLogger("community-user-storage-api")


def env_int(name: str, default: int) -> int:
    value = int(os.environ.get(name, str(default)))
    if value <= 0:
        raise ValueError(f"{name} must be positive")
    return value


LISTEN_HOST = os.environ.get("LISTEN_HOST", "127.0.0.1")
LISTEN_PORT = env_int("LISTEN_PORT", 3910)
STORAGE_ROOT = Path(os.environ.get("STORAGE_ROOT", "/srv/community-storage/user-data/objects"))
TMP_ROOT = Path(os.environ.get("TMP_ROOT", "/srv/community-storage/user-data/tmp"))
USER_QUOTA_BYTES = env_int("USER_QUOTA_BYTES", 10_000_000)
MAX_OBJECT_BYTES = env_int("MAX_OBJECT_BYTES", USER_QUOTA_BYTES)
MAX_OBJECTS_PER_USER = env_int("MAX_OBJECTS_PER_USER", 4096)
MIN_FREE_BYTES = env_int("MIN_FREE_BYTES", 2 * 1024 * 1024 * 1024)
ALLOWED_ORIGINS = frozenset(
    origin.strip()
    for origin in os.environ.get(
        "ALLOWED_ORIGINS", "https://arrow-programming.github.io"
    ).split(",")
    if origin.strip()
)

JWT_ISSUER = os.environ.get("SUPABASE_ISSUER", "")
JWT_AUDIENCE = os.environ.get("SUPABASE_AUDIENCE", "authenticated")
JWT_KID = os.environ.get("SUPABASE_JWT_KID", "")
JWT_X = os.environ.get("SUPABASE_JWT_X", "")
JWT_Y = os.environ.get("SUPABASE_JWT_Y", "")

GARAGE_HOST = os.environ.get("GARAGE_HOST", "127.0.0.1")
GARAGE_PORT = env_int("GARAGE_PORT", 3900)
GARAGE_REGION = os.environ.get("GARAGE_REGION", "garage")
GARAGE_CREDENTIAL_FILE = os.environ.get("GARAGE_CREDENTIAL_FILE", "")
PUBLIC_IMAGE_MAX_BYTES = env_int("PUBLIC_IMAGE_MAX_BYTES", 1_000_000)
PUBLIC_IMAGE_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})
PUBLIC_IMAGE_PATH = re.compile(
    r"^/khan-community/(?:thumbnails|avatars)/"
    r"([0-9a-fA-F-]{36})/"
    r"([A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(?:jpg|jpeg|png|webp))$",
    re.IGNORECASE,
)


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def b64url_decode(value: str) -> bytes:
    try:
        return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    except Exception as exc:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token") from exc


# NIST P-256 / secp256r1 constants.
P256_P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
P256_A = P256_P - 3
P256_B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
P256_G = (
    0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296,
    0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5,
)
P256_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551


Point = tuple[int, int] | None


def point_add(left: Point, right: Point) -> Point:
    if left is None:
        return right
    if right is None:
        return left
    x1, y1 = left
    x2, y2 = right
    if x1 == x2 and (y1 + y2) % P256_P == 0:
        return None
    if left == right:
        if y1 == 0:
            return None
        slope = ((3 * x1 * x1 + P256_A) * pow(2 * y1, -1, P256_P)) % P256_P
    else:
        slope = ((y2 - y1) * pow((x2 - x1) % P256_P, -1, P256_P)) % P256_P
    x3 = (slope * slope - x1 - x2) % P256_P
    y3 = (slope * (x1 - x3) - y1) % P256_P
    return x3, y3


def scalar_multiply(value: int, point: Point) -> Point:
    result: Point = None
    addend = point
    while value:
        if value & 1:
            result = point_add(result, addend)
        addend = point_add(addend, addend)
        value >>= 1
    return result


def public_point(x_b64: str, y_b64: str) -> Point:
    if not x_b64 or not y_b64:
        raise RuntimeError("Supabase public key coordinates are not configured")
    x = int.from_bytes(b64url_decode(x_b64), "big")
    y = int.from_bytes(b64url_decode(y_b64), "big")
    if not (0 <= x < P256_P and 0 <= y < P256_P):
        raise RuntimeError("Supabase public key is outside the P-256 field")
    if (y * y - (x * x * x + P256_A * x + P256_B)) % P256_P != 0:
        raise RuntimeError("Supabase public key is not on P-256")
    return x, y


JWT_PUBLIC_POINT = public_point(JWT_X, JWT_Y) if JWT_X and JWT_Y else None


def verify_es256(signing_input: bytes, signature: bytes, key: Point) -> bool:
    if key is None or len(signature) != 64:
        return False
    r = int.from_bytes(signature[:32], "big")
    s = int.from_bytes(signature[32:], "big")
    if not (1 <= r < P256_N and 1 <= s < P256_N):
        return False
    digest = int.from_bytes(hashlib.sha256(signing_input).digest(), "big")
    inverse = pow(s, -1, P256_N)
    point = point_add(
        scalar_multiply((digest * inverse) % P256_N, P256_G),
        scalar_multiply((r * inverse) % P256_N, key),
    )
    return point is not None and point[0] % P256_N == r


def verify_jwt(token: str, now: int | None = None) -> str:
    if len(token) > 16_384:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")
    parts = token.split(".")
    if len(parts) != 3:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")
    try:
        header = json.loads(b64url_decode(parts[0]))
        claims = json.loads(b64url_decode(parts[1]))
    except (json.JSONDecodeError, UnicodeDecodeError, TypeError) as exc:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token") from exc
    if header.get("alg") != "ES256" or header.get("kid") != JWT_KID:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")
    signed = f"{parts[0]}.{parts[1]}".encode("ascii")
    if not verify_es256(signed, b64url_decode(parts[2]), JWT_PUBLIC_POINT):
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")

    current = int(time.time()) if now is None else now
    try:
        expires = int(claims["exp"])
        subject = str(uuid.UUID(claims["sub"]))
    except (KeyError, TypeError, ValueError) as exc:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token") from exc
    if expires <= current:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Access token expired")
    if int(claims.get("nbf", 0)) > current + 30:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Access token not active")
    if int(claims.get("iat", current)) > current + 300:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")
    if claims.get("iss") != JWT_ISSUER:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")
    audience = claims.get("aud")
    if isinstance(audience, str):
        audience_valid = audience == JWT_AUDIENCE
    elif isinstance(audience, list):
        audience_valid = JWT_AUDIENCE in audience
    else:
        audience_valid = False
    if not audience_valid:
        raise ApiError(HTTPStatus.UNAUTHORIZED, "Invalid access token")
    return subject


PATH_SEGMENT = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$")


def safe_relative_path(raw_path: str) -> Path:
    try:
        decoded = urllib.parse.unquote(raw_path, errors="strict")
    except UnicodeDecodeError as exc:
        raise ApiError(HTTPStatus.BAD_REQUEST, "Invalid object path") from exc
    if not decoded or len(decoded) > 240 or "\\" in decoded:
        raise ApiError(HTTPStatus.BAD_REQUEST, "Invalid object path")
    parts = decoded.split("/")
    if any(not PATH_SEGMENT.fullmatch(part) for part in parts):
        raise ApiError(HTTPStatus.BAD_REQUEST, "Invalid object path")
    return Path(*parts)


def validated_public_image_path(raw_path: str) -> str | None:
    """Return the canonical public image path, or None for every other object."""
    try:
        decoded = urllib.parse.unquote(raw_path, errors="strict")
    except UnicodeDecodeError:
        return None
    if "\\" in decoded or ".." in decoded:
        return None
    match = PUBLIC_IMAGE_PATH.fullmatch(decoded)
    if match is None:
        return None
    try:
        canonical_user = str(uuid.UUID(match.group(1)))
    except ValueError:
        return None
    if canonical_user != match.group(1).lower():
        return None
    return decoded


def garage_credentials() -> tuple[str, str]:
    credential_path = GARAGE_CREDENTIAL_FILE
    if not credential_path:
        credential_directory = os.environ.get("CREDENTIALS_DIRECTORY", "")
        if credential_directory:
            credential_path = str(Path(credential_directory) / "garage_image_reader")
    if not credential_path:
        raise RuntimeError("Garage image-reader credential is not configured")

    values: dict[str, str] = {}
    for line in Path(credential_path).read_text(encoding="utf-8").splitlines():
        if ":" not in line:
            continue
        name, value = line.split(":", 1)
        values[name.strip().lower()] = value.strip()
    key_id = values.get("key id") or values.get("access key id")
    secret = values.get("secret key") or values.get("secret access key")
    if not key_id or not secret:
        raise RuntimeError("Garage image-reader credential has an unknown format")
    return key_id, secret


def signed_garage_headers(method: str, path: str, now: datetime.datetime | None = None) -> dict[str, str]:
    key_id, secret = garage_credentials()
    current = now or datetime.datetime.now(datetime.timezone.utc)
    amz_date = current.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = current.strftime("%Y%m%d")
    host = f"{GARAGE_HOST}:{GARAGE_PORT}"
    payload_hash = hashlib.sha256(b"").hexdigest()
    canonical_uri = urllib.parse.quote(path, safe="/-_.~")
    canonical_headers = (
        f"host:{host}\n"
        f"x-amz-content-sha256:{payload_hash}\n"
        f"x-amz-date:{amz_date}\n"
    )
    signed_headers = "host;x-amz-content-sha256;x-amz-date"
    canonical_request = "\n".join(
        [method, canonical_uri, "", canonical_headers, signed_headers, payload_hash]
    )
    scope = f"{date_stamp}/{GARAGE_REGION}/s3/aws4_request"
    string_to_sign = "\n".join(
        [
            "AWS4-HMAC-SHA256",
            amz_date,
            scope,
            hashlib.sha256(canonical_request.encode()).hexdigest(),
        ]
    )

    def sign(key: bytes, value: str) -> bytes:
        return hmac.new(key, value.encode(), hashlib.sha256).digest()

    date_key = sign(("AWS4" + secret).encode(), date_stamp)
    region_key = sign(date_key, GARAGE_REGION)
    service_key = sign(region_key, "s3")
    signing_key = sign(service_key, "aws4_request")
    signature = hmac.new(signing_key, string_to_sign.encode(), hashlib.sha256).hexdigest()
    authorization = (
        f"AWS4-HMAC-SHA256 Credential={key_id}/{scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )
    return {
        "Host": host,
        "X-Amz-Content-Sha256": payload_hash,
        "X-Amz-Date": amz_date,
        "Authorization": authorization,
    }


def fetch_public_image(method: str, path: str) -> tuple[bytes, str, dict[str, str]]:
    connection = http.client.HTTPConnection(GARAGE_HOST, GARAGE_PORT, timeout=10)
    try:
        connection.request(method, path, headers=signed_garage_headers(method, path))
        response = connection.getresponse()
        if response.status == HTTPStatus.NOT_FOUND:
            response.read()
            raise ApiError(HTTPStatus.NOT_FOUND, "Image not found")
        if response.status != HTTPStatus.OK:
            LOG.warning("Garage image read returned %s", response.status)
            response.read()
            raise ApiError(HTTPStatus.NOT_FOUND, "Image not found")
        try:
            length = int(response.getheader("Content-Length", "0"))
        except ValueError as exc:
            response.read()
            raise ApiError(HTTPStatus.BAD_GATEWAY, "Invalid image response") from exc
        content_type = response.getheader("Content-Type", "").split(";", 1)[0].lower()
        if length < 0 or length > PUBLIC_IMAGE_MAX_BYTES or content_type not in PUBLIC_IMAGE_TYPES:
            response.read()
            raise ApiError(HTTPStatus.NOT_FOUND, "Image not found")
        payload = response.read(PUBLIC_IMAGE_MAX_BYTES + 1)
        if len(payload) > PUBLIC_IMAGE_MAX_BYTES or (method == "GET" and len(payload) != length):
            raise ApiError(HTTPStatus.BAD_GATEWAY, "Invalid image response")
        if method == "HEAD":
            payload = b"\0" * length
        headers = {
            "Cache-Control": "public, max-age=86400, immutable",
            "ETag": response.getheader("ETag", ""),
            "Last-Modified": response.getheader("Last-Modified", ""),
        }
        return payload, content_type, {name: value for name, value in headers.items() if value}
    finally:
        connection.close()


@dataclass(frozen=True)
class ObjectInfo:
    path: str
    size: int
    modified: int
    etag: str

    def as_dict(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "size": self.size,
            "modified": self.modified,
            "etag": self.etag,
        }


class Storage:
    def __init__(self, root: Path, temp_root: Path, quota: int, max_objects: int):
        self.root = root
        self.temp_root = temp_root
        self.quota = quota
        self.max_objects = max_objects
        self._locks_guard = threading.Lock()
        self._locks: dict[str, threading.Lock] = {}
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.temp_root.mkdir(parents=True, exist_ok=True, mode=0o700)

    def _lock(self, user_id: str) -> threading.Lock:
        with self._locks_guard:
            return self._locks.setdefault(user_id, threading.Lock())

    def _user_root(self, user_id: str) -> Path:
        canonical = str(uuid.UUID(user_id))
        return self.root / canonical

    def _path(self, user_id: str, relative: Path) -> Path:
        user_root = self._user_root(user_id)
        target = user_root.joinpath(relative)
        if user_root not in target.parents:
            raise ApiError(HTTPStatus.BAD_REQUEST, "Invalid object path")
        return target

    @staticmethod
    def _etag(path: Path) -> str:
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(65_536), b""):
                digest.update(chunk)
        return digest.hexdigest()

    def list(self, user_id: str) -> list[ObjectInfo]:
        user_root = self._user_root(user_id)
        if not user_root.exists():
            return []
        objects: list[ObjectInfo] = []
        for path in sorted(user_root.rglob("*")):
            if path.is_symlink() or not path.is_file():
                continue
            stat = path.stat()
            objects.append(
                ObjectInfo(
                    path=path.relative_to(user_root).as_posix(),
                    size=stat.st_size,
                    modified=int(stat.st_mtime),
                    etag=self._etag(path),
                )
            )
        return objects

    def usage(self, user_id: str) -> tuple[int, int]:
        objects = self.list(user_id)
        return sum(item.size for item in objects), len(objects)

    def get(self, user_id: str, relative: Path) -> tuple[Path, ObjectInfo]:
        target = self._path(user_id, relative)
        if target.is_symlink() or not target.is_file():
            raise ApiError(HTTPStatus.NOT_FOUND, "Object not found")
        stat = target.stat()
        return target, ObjectInfo(relative.as_posix(), stat.st_size, int(stat.st_mtime), self._etag(target))

    def put(self, user_id: str, relative: Path, source: Any, length: int) -> tuple[ObjectInfo, bool]:
        if length <= 0 or length > MAX_OBJECT_BYTES:
            raise ApiError(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Object exceeds the size limit")
        if shutil.disk_usage(self.root).free < MIN_FREE_BYTES:
            raise ApiError(HTTPStatus.INSUFFICIENT_STORAGE, "Storage temporarily unavailable")

        temp_name: str | None = None
        digest = hashlib.sha256()
        remaining = length
        try:
            with tempfile.NamedTemporaryFile(dir=self.temp_root, delete=False) as temp:
                temp_name = temp.name
                while remaining:
                    chunk = source.read(min(65_536, remaining))
                    if not chunk:
                        raise ApiError(HTTPStatus.BAD_REQUEST, "Request body ended early")
                    temp.write(chunk)
                    digest.update(chunk)
                    remaining -= len(chunk)
                temp.flush()
                os.fsync(temp.fileno())
            os.chmod(temp_name, 0o600)

            with self._lock(user_id):
                objects = self.list(user_id)
                target = self._path(user_id, relative)
                old_size = target.stat().st_size if target.is_file() and not target.is_symlink() else 0
                is_new = old_size == 0 and not target.exists()
                used = sum(item.size for item in objects)
                if used - old_size + length > self.quota:
                    raise ApiError(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "User storage quota exceeded")
                if is_new and len(objects) >= self.max_objects:
                    raise ApiError(HTTPStatus.CONFLICT, "Object count limit reached")
                target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                os.replace(temp_name, target)
                temp_name = None
                os.chmod(target, 0o600)
                stat = target.stat()
                return (
                    ObjectInfo(relative.as_posix(), length, int(stat.st_mtime), digest.hexdigest()),
                    is_new,
                )
        finally:
            if temp_name:
                try:
                    os.unlink(temp_name)
                except FileNotFoundError:
                    pass

    def delete(self, user_id: str, relative: Path) -> None:
        with self._lock(user_id):
            target, _ = self.get(user_id, relative)
            target.unlink()
            user_root = self._user_root(user_id)
            parent = target.parent
            while parent != user_root:
                try:
                    parent.rmdir()
                except OSError:
                    break
                parent = parent.parent
            try:
                user_root.rmdir()
            except OSError:
                pass


STORAGE = Storage(STORAGE_ROOT, TMP_ROOT, USER_QUOTA_BYTES, MAX_OBJECTS_PER_USER)


class ApiHandler(BaseHTTPRequestHandler):
    server_version = "CommunityStorageAPI/1"
    sys_version = ""
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        LOG.info("%s %s", self.client_address[0], fmt % args)

    def _origin(self) -> str | None:
        return self.headers.get("Origin")

    def _origin_allowed(self) -> bool:
        origin = self._origin()
        return origin is None or origin in ALLOWED_ORIGINS

    def _security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Robots-Tag", "noindex, nofollow, noarchive")
        origin = self._origin()
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")

    def _send_bytes(
        self,
        status: int,
        payload: bytes = b"",
        content_type: str = "application/json; charset=utf-8",
        headers: dict[str, str] | None = None,
        include_body: bool = True,
    ) -> None:
        self.send_response(status)
        self._security_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        if include_body and payload:
            self.wfile.write(payload)

    def _send_public_image(
        self,
        payload: bytes,
        content_type: str,
        headers: dict[str, str],
        include_body: bool,
    ) -> None:
        self.send_response(HTTPStatus.OK)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Robots-Tag", "noindex, nofollow, noarchive")
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        origin = self._origin()
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        if include_body and payload:
            self.wfile.write(payload)

    def _json(self, status: int, body: dict[str, Any], headers: dict[str, str] | None = None) -> None:
        payload = json.dumps(body, separators=(",", ":"), sort_keys=True).encode("utf-8")
        self._send_bytes(status, payload, headers=headers)

    def _error(self, error: ApiError) -> None:
        self._json(error.status, {"error": error.message})

    def _check_origin(self) -> None:
        if not self._origin_allowed():
            raise ApiError(HTTPStatus.FORBIDDEN, "Origin not allowed")

    def _user(self) -> str:
        authorization = self.headers.get("Authorization", "")
        if not authorization.startswith("Bearer "):
            raise ApiError(HTTPStatus.UNAUTHORIZED, "Bearer access token required")
        return verify_jwt(authorization[7:].strip())

    def _route(self) -> tuple[str, Path | None]:
        path = urllib.parse.urlsplit(self.path).path
        if path == "/api/v1/storage/quota":
            return "quota", None
        if path == "/api/v1/storage/objects":
            return "objects", None
        prefix = "/api/v1/storage/objects/"
        if path.startswith(prefix):
            return "object", safe_relative_path(path[len(prefix):])
        raise ApiError(HTTPStatus.NOT_FOUND, "Endpoint not found")

    def do_OPTIONS(self) -> None:
        try:
            self._check_origin()
            requested = self.headers.get("Access-Control-Request-Method", "")
            if requested not in {"GET", "HEAD", "PUT", "DELETE"}:
                raise ApiError(HTTPStatus.METHOD_NOT_ALLOWED, "Method not allowed")
            self.send_response(HTTPStatus.NO_CONTENT)
            self._security_headers()
            self.send_header("Access-Control-Allow-Methods", "GET, HEAD, PUT, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, If-None-Match")
            self.send_header("Access-Control-Max-Age", "3600")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except ApiError as error:
            self._error(error)

    def do_GET(self) -> None:
        self._handle_get(include_body=True)

    def do_HEAD(self) -> None:
        self._handle_get(include_body=False)

    def _handle_get(self, include_body: bool) -> None:
        try:
            request_path = urllib.parse.urlsplit(self.path).path
            image_path = validated_public_image_path(request_path)
            if image_path is not None:
                self._check_origin()
                payload, content_type, headers = fetch_public_image(
                    "GET" if include_body else "HEAD", image_path
                )
                self._send_public_image(payload, content_type, headers, include_body)
                return
            if request_path.startswith("/khan-community/thumbnails/") or request_path.startswith(
                "/khan-community/avatars/"
            ):
                raise ApiError(HTTPStatus.NOT_FOUND, "Image not found")
            if request_path == "/api/healthz":
                self._check_origin()
                payload = json.dumps({"status": "ok"}, separators=(",", ":")).encode()
                self._send_bytes(HTTPStatus.OK, payload, include_body=include_body)
                return
            self._check_origin()
            user_id = self._user()
            route, relative = self._route()
            if route == "quota":
                used, count = STORAGE.usage(user_id)
                self._json(
                    HTTPStatus.OK,
                    {
                        "quotaBytes": USER_QUOTA_BYTES,
                        "usedBytes": used,
                        "remainingBytes": USER_QUOTA_BYTES - used,
                        "objectCount": count,
                        "maxObjects": MAX_OBJECTS_PER_USER,
                    },
                )
            elif route == "objects":
                objects = [item.as_dict() for item in STORAGE.list(user_id)]
                self._json(HTTPStatus.OK, {"objects": objects})
            elif route == "object" and relative is not None:
                path, info = STORAGE.get(user_id, relative)
                etag = f'"{info.etag}"'
                if self.headers.get("If-None-Match") == etag:
                    self._send_bytes(HTTPStatus.NOT_MODIFIED, headers={"ETag": etag}, include_body=False)
                    return
                payload = path.read_bytes() if include_body else b"\0" * info.size
                self._send_bytes(
                    HTTPStatus.OK,
                    payload,
                    content_type="application/octet-stream",
                    headers={"ETag": etag, "Last-Modified": str(info.modified)},
                    include_body=include_body,
                )
        except ApiError as error:
            self._error(error)
        except Exception:
            LOG.exception("Unhandled GET failure")
            self._error(ApiError(HTTPStatus.INTERNAL_SERVER_ERROR, "Internal server error"))

    def do_PUT(self) -> None:
        try:
            self._check_origin()
            user_id = self._user()
            route, relative = self._route()
            if route != "object" or relative is None:
                raise ApiError(HTTPStatus.METHOD_NOT_ALLOWED, "Method not allowed")
            if self.headers.get("Transfer-Encoding"):
                raise ApiError(HTTPStatus.LENGTH_REQUIRED, "Content-Length required")
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError as exc:
                raise ApiError(HTTPStatus.LENGTH_REQUIRED, "Content-Length required") from exc
            info, created = STORAGE.put(user_id, relative, self.rfile, length)
            self._json(
                HTTPStatus.CREATED if created else HTTPStatus.OK,
                {"object": info.as_dict()},
                headers={"ETag": f'"{info.etag}"'},
            )
        except ApiError as error:
            self._error(error)
        except Exception:
            LOG.exception("Unhandled PUT failure")
            self._error(ApiError(HTTPStatus.INTERNAL_SERVER_ERROR, "Internal server error"))

    def do_DELETE(self) -> None:
        try:
            self._check_origin()
            user_id = self._user()
            route, relative = self._route()
            if route != "object" or relative is None:
                raise ApiError(HTTPStatus.METHOD_NOT_ALLOWED, "Method not allowed")
            STORAGE.delete(user_id, relative)
            self._send_bytes(HTTPStatus.NO_CONTENT)
        except ApiError as error:
            self._error(error)
        except Exception:
            LOG.exception("Unhandled DELETE failure")
            self._error(ApiError(HTTPStatus.INTERNAL_SERVER_ERROR, "Internal server error"))


def main() -> None:
    if not JWT_ISSUER or not JWT_KID or JWT_PUBLIC_POINT is None:
        raise RuntimeError("Supabase JWT verification is not configured")
    garage_credentials()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    server = ThreadingHTTPServer((LISTEN_HOST, LISTEN_PORT), ApiHandler)
    server.daemon_threads = True
    LOG.info(
        "listening on %s:%d; quota=%d bytes; origins=%s",
        LISTEN_HOST,
        LISTEN_PORT,
        USER_QUOTA_BYTES,
        ",".join(sorted(ALLOWED_ORIGINS)),
    )
    server.serve_forever()


if __name__ == "__main__":
    main()
