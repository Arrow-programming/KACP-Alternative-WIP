"""Loopback Supabase adapter. Mirror by default, private API only after promotion."""
from contextlib import nullcontext
import hashlib
import http.client
import json
import logging
import os
from pathlib import Path
import shutil
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

# Use the exact deployed handler for token validation, route matching and CORS.
# Its constructor must never create directories inside the production tree.
HOME = Path(os.environ["BRIDGE_HOME"])
PRIVATE_BACKEND = os.environ.get("PRIVATE_BACKEND", "mirror")
PRIMARY = PRIVATE_BACKEND in ("fractal", "seaweed")
NATIVE = os.environ.get("PUBLIC_BACKEND", "mirror") == "native"
if NATIVE and not PRIMARY:
    raise RuntimeError("native routing requires a writable private backend")
SOURCE = None if NATIVE else Path(os.environ["BRIDGE_SOURCE"])
CREDS = Path(os.environ["CREDENTIALS_DIRECTORY"])
os.environ.update(STORAGE_ROOT=str(HOME / "scratch"), TMP_ROOT=str(HOME / "tmp"),
                  GARAGE_CREDENTIAL_FILE=str(CREDS / "garage_image_reader"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import community as api
import v2_policy

PUBLIC = "garage"
BUCKET = "khan-community"
GATEWAY = int(os.environ.get("FRACTAL_PORT", "18742"))
LOG = logging.getLogger("fractal-bridge")
PUBLIC_PROJECT_PREFIX = "/api/v1/storage/public/projects/"
PUBLICATION_LOOKUP_URL = os.environ.get("PUBLICATION_LOOKUP_URL", "").rstrip("/")


def digest(data):
    return hashlib.sha256(data).hexdigest()


class Gateway:
    """One service identity per data class. Never forward a Supabase token."""
    def __init__(self, credential):
        self.login = json.loads((CREDS / credential).read_text())
        self.token = None

    def call(self, method, path, body=None, media="application/octet-stream"):
        conn = http.client.HTTPConnection("127.0.0.1", GATEWAY, timeout=45)
        try:
            headers = {"Content-Type": media}
            if self.token:
                headers["Authorization"] = "Bearer " + self.token
            conn.request(method, "/v1/" + path, body, headers)
            response = conn.getresponse()
            data = response.read(10_000_001)
            if len(data) > 10_000_000:
                raise ValueError("unexpected gateway response size")
            return response.status, data
        finally:
            conn.close()

    def object(self, method, oid, data=None, media="application/octet-stream"):
        path = "objects/" + str(uuid.UUID(oid))
        for _ in range(2):
            if not self.token:
                status, raw = self.call("POST", "auth/login", json.dumps(self.login), "application/json")
                if status != 200:
                    raise RuntimeError("Fractal login failed")
                self.token = json.loads(raw)["token"]
            status, result = self.call(method, path, data, media)
            if status != 401:
                break
            self.token = None
        if method == "DELETE" and status == 404:
            return None
        if status not in (200, 201, 204):
            raise RuntimeError(f"Fractal {method} returned {status}")
        return result


class SeaweedGateway:
    """Private project objects in a bucket inaccessible to the image key."""
    def __init__(self):
        import boto3
        from botocore.config import Config
        from botocore.exceptions import ClientError
        self.ClientError = ClientError
        credentials = json.loads((CREDS / "seaweed").read_text())
        self.bucket = "clovercode-private"
        self.s3 = boto3.client(
            "s3", endpoint_url=os.environ["SEAWEED_S3_ENDPOINT"],
            region_name="garage", aws_access_key_id=credentials["accessKey"],
            aws_secret_access_key=credentials["secretKey"],
            config=Config(signature_version="s3v4", proxies={},
                          s3={"addressing_style": "path"}, connect_timeout=3,
                          read_timeout=20, retries={"max_attempts": 2}),
        )

    def object(self, method, oid, data=None, media="application/octet-stream"):
        key = "objects/" + str(uuid.UUID(oid))
        if method == "PUT":
            self.s3.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=media)
            return b""
        if method == "GET":
            result = self.s3.get_object(Bucket=self.bucket, Key=key)
            try:
                return result["Body"].read(100_000_001)
            finally:
                result["Body"].close()
        if method == "DELETE":
            self.s3.delete_object(Bucket=self.bucket, Key=key)
            return None
        raise ValueError("unsupported method")


class Blob:
    def __init__(self, data):
        self.data = data

    def read_bytes(self):
        return self.data


class Index:
    """Publish only verified versions. Retire displaced UUIDs after index commit."""
    def __init__(self, public, private):
        self.gateways = {True: public, False: private}
        self.lock = threading.RLock()
        self.db = sqlite3.connect(HOME / "index.sqlite", check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA busy_timeout=15000")
        self.db.executescript("""
        PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS files(
          owner TEXT, path TEXT, oid TEXT UNIQUE, size INTEGER, modified INTEGER,
          sha TEXT, tag TEXT, media TEXT, last_modified TEXT, source_version TEXT,
          misses INTEGER DEFAULT 0, PRIMARY KEY(owner,path));
        CREATE TABLE IF NOT EXISTS retired(oid TEXT PRIMARY KEY, public INTEGER);
        """)

    def row(self, owner, key):
        return self.db.execute("SELECT * FROM files WHERE owner=? AND path=?", (owner, key)).fetchone()

    def read(self, row):
        raw = self.gateways[row["owner"] == PUBLIC].object("GET", row["oid"])
        if digest(raw) != row["sha"] or len(raw) != row["size"]:
            raise ValueError("verification failed")
        return raw

    def clean(self):
        with self.lock:
            for oid, public in self.db.execute("SELECT oid,public FROM retired").fetchall():
                self.gateways[bool(public)].object("DELETE", oid)
                with self.db:
                    self.db.execute("DELETE FROM retired WHERE oid=?", (oid,))

    def publish(self, owner, key, data, modified, version="", media="application/octet-stream",
                tag="", last_modified=""):
        if not data or len(data) > 100_000_000:
            raise ValueError("unsupported body size")
        if shutil.disk_usage(HOME).free < api.MIN_FREE_BYTES:
            raise api.ApiError(507, "Storage temporarily unavailable")
        sha = digest(data)
        with self.lock:
            old = self.row(owner, key)
            changed = not old or old["sha"] != sha
            public = owner == PUBLIC
            if changed:
                oid = str(uuid.uuid4())
                # A crash before publishing leaves a pending UUID for cleanup.
                with self.db:
                    self.db.execute("INSERT INTO retired VALUES (?,?)", (oid, public))
                peer = self.gateways[public]
                peer.object("PUT", oid, data, media)
                if peer.object("GET", oid) != data:
                    raise ValueError("readback mismatch")
            else:
                oid = old["oid"]
            with self.db:
                if changed and old:
                    self.db.execute("INSERT INTO retired VALUES (?,?)", (old["oid"], public))
                self.db.execute("REPLACE INTO files VALUES (?,?,?,?,?,?,?,?,?,?,0)",
                                (owner,key,oid,len(data),modified,sha,tag or sha,media,last_modified,version))
                self.db.execute("DELETE FROM retired WHERE oid=?", (oid,))
            return changed

    def remove(self, row):
        with self.lock, self.db:
            self.db.execute("INSERT INTO retired VALUES (?,?)", (row["oid"], row["owner"] == PUBLIC))
            self.db.execute("DELETE FROM files WHERE oid=?", (row["oid"],))

    @staticmethod
    def info(row):
        return api.ObjectInfo(row["path"], row["size"], row["modified"], row["sha"])

    def list(self, user):
        owner = str(uuid.UUID(user))
        with self.lock:
            return [self.info(row) for row in self.db.execute(
                "SELECT * FROM files WHERE owner=? ORDER BY path", (owner,)) if visible(row)]

    def usage(self, user):
        rows = self.list(user)
        return sum(r.size for r in rows), len(rows)

    def get(self, user, relative):
        with self.lock:
            row = self.row(str(uuid.UUID(user)), relative.as_posix())
            if row is None or not visible(row):
                raise api.ApiError(404, "Object not found")
            return Blob(self.read(row)), self.info(row)

    def put(self, user, relative, stream, length):
        if not PRIMARY:
            raise api.ApiError(503, "Mirror is read only")
        if not 0 < length <= 100_000_000:
            raise api.ApiError(413, "Object exceeds the size limit")
        data = stream.read(length)
        if len(data) != length:
            raise api.ApiError(400, "Incomplete object")
        owner, key = str(uuid.UUID(user)), relative.as_posix()
        with self.lock, (v2_policy.ACTIVE.write_guard() if v2_policy.ACTIVE else nullcontext()):
            limits = v2_policy.limits(owner)
            if length > limits["max_object_bytes"]:
                raise api.ApiError(413, "Object exceeds the size limit")
            used, count = self.usage(owner)
            image_bytes, image_count = v2_policy.image_usage(owner)
            used += image_bytes
            count += image_count
            old = self.row(owner, key)
            updated = used + length - (old["size"] if old else 0)
            if updated > limits["quota_bytes"] and updated > used:
                raise api.ApiError(413, "User storage quota exceeded")
            if not old and count >= limits["max_objects"]:
                raise api.ApiError(409, "Object count limit reached")
            self.publish(owner, key, data, int(time.time()))
            return self.info(self.row(owner, key)), old is None

    def delete(self, user, relative):
        if not PRIMARY:
            raise api.ApiError(503, "Mirror is read only")
        with self.lock:
            row = self.row(str(uuid.UUID(user)), relative.as_posix())
            if row is None:
                raise api.ApiError(404, "Object not found")
            self.remove(row)


def garage():
    import boto3
    from botocore.config import Config
    key, secret = api.garage_credentials()
    return boto3.client("s3", endpoint_url="http://127.0.0.1:3900", region_name=api.GARAGE_REGION,
                        aws_access_key_id=key, aws_secret_access_key=secret,
                        config=Config(proxies={}, signature_version="s3v4", connect_timeout=3,
                                      read_timeout=10, retries={"max_attempts": 2}, s3={"addressing_style":"path"}))


def public_path(key):
    path = "/" + BUCKET + "/" + key
    return "%" not in path and api.validated_public_image_path(path) == path


def private_files():
    if not SOURCE.is_dir() or SOURCE.is_symlink():
        raise RuntimeError("source unavailable")
    for directory in SOURCE.iterdir():
        if directory.is_symlink() or not directory.is_dir():
            raise ValueError("unexpected source entry")
        owner = str(uuid.UUID(directory.name))
        if owner != directory.name:
            raise ValueError("noncanonical owner")
        for root, dirs, files in os.walk(directory, onerror=raise_error):
            if any((Path(root) / d).is_symlink() for d in dirs):
                raise ValueError("invalid source directory")
            for name in files:
                path = Path(root) / name
                key = path.relative_to(directory).as_posix()
                if api.safe_relative_path(key).as_posix() != key or path.is_symlink() or not path.is_file():
                    raise ValueError("invalid source path")
                yield owner, key, path


def raise_error(error):
    raise error


def ident(st):
    return f"{st.st_ino}-{st.st_mtime_ns}-{st.st_size}"


def visible(row):
    if PRIMARY:
        return True
    path = SOURCE / row["owner"] / row["path"]
    try:
        return not path.is_symlink() and ident(path.stat()) == row["source_version"]
    except FileNotFoundError:
        return False


class Mirror:
    def __init__(self, db, s3):
        self.db, self.s3 = db, s3

    def current(self, owner, key, version):
        with self.db.lock:
            row = self.db.row(owner, key)
            if row and row["source_version"] == version:
                if row["misses"]:
                    with self.db.db:
                        self.db.db.execute("UPDATE files SET misses=0 WHERE oid=?", (row["oid"],))
                return True
            return False

    def images(self, seen, stats, audit):
        for page in self.s3.get_paginator("list_objects_v2").paginate(Bucket=BUCKET):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                if not public_path(key) or not 0 < obj["Size"] <= api.PUBLIC_IMAGE_MAX_BYTES:
                    stats["excluded"] += 1
                    continue
                version = f"{obj['ETag']}-{obj['Size']}-{obj['LastModified'].timestamp()}"
                if not audit and self.current(PUBLIC, key, version):
                    seen.add((PUBLIC, key))
                    continue
                item = self.s3.get_object(Bucket=BUCKET, Key=key, IfMatch=obj["ETag"])
                try:
                    media = item["ContentType"].split(";")[0].lower()
                    if media not in api.PUBLIC_IMAGE_TYPES:
                        stats["excluded"] += 1
                        continue
                    data = item["Body"].read(api.PUBLIC_IMAGE_MAX_BYTES+1)
                finally:
                    item["Body"].close()
                if len(data) != obj["Size"] or item["ETag"] != obj["ETag"]:
                    raise ValueError("source changed while copying")
                seen.add((PUBLIC, key))
                changed = self.db.publish(PUBLIC,key,data,int(item["LastModified"].timestamp()),
                                          version,media,item["ETag"],item["ResponseMetadata"]["HTTPHeaders"]["last-modified"])
                stats["copied"] += int(changed)
                if audit and not changed:
                    with self.db.lock:
                        self.db.read(self.db.row(PUBLIC,key))

    def private(self, seen, stats, audit):
        for owner, key, path in private_files():
            seen.add((owner,key))
            st = path.stat()
            version = ident(st)
            if not audit and self.current(owner,key,version):
                continue
            with path.open("rb") as source:
                data = source.read(api.MAX_OBJECT_BYTES+1)
            if len(data) != st.st_size or ident(path.stat()) != version:
                raise ValueError("private source changed")
            changed = self.db.publish(owner,key,data,int(st.st_mtime),version)
            stats["copied"] += int(changed)
            if audit and not changed:
                with self.db.lock:
                    self.db.read(self.db.row(owner,key))

    def confirm_absent(self, row):
        if row["owner"] != PUBLIC:
            try:
                (SOURCE / row["owner"] / row["path"]).stat()
            except FileNotFoundError:
                return True
            return False
        from botocore.exceptions import ClientError
        try:
            self.s3.head_object(Bucket=BUCKET, Key=row["path"])
        except ClientError as error:
            if error.response["ResponseMetadata"]["HTTPStatusCode"] == 404:
                return True
            raise
        return False

    def sync(self, audit=False):
        stats = dict(copied=0, excluded=0, removed=0, audited=audit)
        seen = set()
        self.images(seen,stats,audit)
        if not PRIMARY:
            self.private(seen,stats,audit)
        # No deletion on a failed listing. Require two scans and a direct check.
        with self.db.lock:
            for row in self.db.db.execute("SELECT * FROM files").fetchall():
                if PRIMARY and row["owner"] != PUBLIC:
                    continue
                if (row["owner"], row["path"]) in seen:
                    continue
                if not row["misses"]:
                    with self.db.db:
                        self.db.db.execute("UPDATE files SET misses=1 WHERE oid=?", (row["oid"],))
                elif self.confirm_absent(row):
                    self.db.remove(row)
                    stats["removed"] += 1
            self.db.clean()
            stats["images"] = sum(owner == PUBLIC for owner, _ in seen)
            stats["private"] = len(seen) - stats["images"]
            stats["bytes"] = self.db.db.execute("SELECT COALESCE(SUM(size),0) FROM files").fetchone()[0]
        return stats

    def image(self, method, path):
        key = path[len(BUCKET)+2:]
        if not public_path(key):
            raise api.ApiError(404, "Image not found")
        # Never make a stale/deleted image visible during the reconciliation interval.
        with self.db.lock:
            row = self.db.row(PUBLIC, key)
            if not row:
                raise api.ApiError(404, "Image not found")
            try:
                current = self.s3.head_object(Bucket=BUCKET, Key=key)
            except Exception as exc:
                raise api.ApiError(404, "Image not found") from exc
            if (current["ETag"] != row["tag"] or current["ContentLength"] != row["size"]
                    or current["ContentType"].split(";")[0].lower() != row["media"]):
                raise api.ApiError(404, "Image not found")
            headers = {"Cache-Control":"public, max-age=86400, immutable",
                       "ETag":row["tag"], "Last-Modified":row["last_modified"]}
            return self.db.read(row) if method == "GET" else bytes(row["size"]), row["media"], headers


def public_project_id(path):
    if not path.startswith(PUBLIC_PROJECT_PREFIX):
        return None
    suffix = path[len(PUBLIC_PROJECT_PREFIX):].split("/")
    if len(suffix) != 2 or suffix[1] != "code":
        raise api.ApiError(404, "Project code not found")
    try:
        project_id = str(uuid.UUID(suffix[0]))
    except ValueError as exc:
        raise api.ApiError(404, "Project code not found") from exc
    if project_id != suffix[0]:
        raise api.ApiError(404, "Project code not found")
    return project_id


def published_project_owner(project_id):
    if not PUBLICATION_LOOKUP_URL:
        raise api.ApiError(503, "Publication lookup unavailable")
    request = urllib.request.Request(
        f"{PUBLICATION_LOOKUP_URL}/v1/published/{project_id}",
        headers={"Accept": "application/json"},
    )
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(request, timeout=4) as response:
            payload = response.read(256)
            if response.read(1):
                raise ValueError("Oversized publication response")
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise api.ApiError(404, "Project code not found") from exc
        raise api.ApiError(503, "Publication lookup unavailable") from exc
    except (OSError, ValueError) as exc:
        raise api.ApiError(503, "Publication lookup unavailable") from exc
    try:
        owner = json.loads(payload)["author_id"]
        return str(uuid.UUID(owner))
    except (KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise api.ApiError(503, "Publication lookup unavailable") from exc


class Handler(api.ApiHandler):
    def log_message(self, fmt, *args):
        pass  # Avoid path, account, and query string logs.

    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def _handle_get(self, include_body):
        try:
            parsed = urllib.parse.urlsplit(self.path)
            project_id = public_project_id(parsed.path)
            if project_id is None:
                return super()._handle_get(include_body)
            self._check_origin()
            if parsed.query:
                raise api.ApiError(404, "Project code not found")
            owner = published_project_owner(project_id)
            relative = api.safe_relative_path(f"projects/{project_id}/code.json")
            blob, info = api.STORAGE.get(owner, relative)
            etag = f'"{info.etag}"'
            if self.headers.get("If-None-Match") == etag:
                self._send_bytes(304, headers={"ETag": etag}, include_body=False)
                return
            self._send_bytes(
                200,
                blob.read_bytes(),
                content_type="application/json; charset=utf-8",
                headers={"ETag": etag},
                include_body=include_body,
            )
        except api.ApiError as error:
            self._error(error)
        except Exception:
            LOG.exception("Public project read failed")
            self._error(api.ApiError(500, "Internal server error"))

    def do_PUT(self):
        self.close_connection = True
        super().do_PUT()


def private_only(_method, _path):
    # In native mode the TLS proxy routes the entire bucket to fractal-s3.
    raise api.ApiError(404, "Image not found")


def configure_storage():
    private = SeaweedGateway() if PRIVATE_BACKEND == "seaweed" else Gateway("projects")
    db = Index(None if NATIVE else Gateway("images"), private)
    if NATIVE:
        if db.db.execute("SELECT 1 FROM retired WHERE public=1 LIMIT 1").fetchone():
            raise RuntimeError("finish image reconciliation before promotion")
        mirror = None
        api.fetch_public_image = private_only
    else:
        mirror = Mirror(db, garage())
        api.fetch_public_image = mirror.image
    api.STORAGE = db
    return db, mirror


def main(handler_class=Handler):
    if not api.JWT_ISSUER or not api.JWT_KID or api.JWT_PUBLIC_POINT is None:
        raise RuntimeError("Supabase trust configuration missing")
    if not PUBLICATION_LOOKUP_URL:
        raise RuntimeError("Publication lookup is not configured")
    logging.basicConfig(level=logging.INFO,format="%(levelname)s %(message)s")
    db, mirror = configure_storage()
    server = api.ThreadingHTTPServer(("127.0.0.1",api.LISTEN_PORT), handler_class)
    server.daemon_threads = True

    def worker():
        count = 0
        while True:
            try:
                if mirror is None:
                    db.clean()
                    time.sleep(60)
                    continue
                stats = mirror.sync(audit=count % 1440 == 0)
                stats["completed_at"] = int(time.time())
                temp = HOME / "last.tmp"
                temp.write_text(json.dumps(stats))
                os.replace(temp,HOME / "last.json")
                if stats["copied"] or stats["removed"] or stats["audited"]:
                    LOG.info("mirror %s",stats)
                count += 1
            except Exception as exc:
                LOG.error("reconciliation failed (%s)",type(exc).__name__)
            time.sleep(60)

    threading.Thread(target=worker, daemon=True).start()
    server.serve_forever()


if __name__ == "__main__":
    main()
