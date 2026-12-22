#!/usr/bin/python3
"""Build and deploy a bounded CloverCode API bundle.

The server-side ``serve`` command is the forced SSH command for the dedicated
deployment key. It reads a bundle from stdin; it never accepts a remote shell
command or a destination path from the caller.
"""

import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import time


SOURCE = Path(__file__).resolve().parents[2] / "services" / "storage-api"
TARGET = Path("/opt/clovercode-v2-stage")
LOOKUP_TARGET = Path("/opt/clovercode/publication_lookup.py")
POLICY = Path("/var/lib/seaweedfs-clovercode-v2-stage/api/policy.sqlite")
SERVICE = "clovercode-v2-api-stage.service"
LOOKUP_SERVICE = "clovercode-publication-lookup.service"
API_FILES = (
    "community.py", "bridge.py", "v2.py", "v2_code.py", "v2_content.py",
    "v2_discovery.py", "publication_lookup.py",
    "v2_images.py", "v2_permissions.py", "v2_policy.py", "v2_records.py",
    "v2_social.py", "v2_storage.py",
)
CONTRACT_FILES = ("contract.md", "openapi-v2.json")
REQUIRED = frozenset(API_FILES + CONTRACT_FILES)
KIND_NAME = re.compile(r"[a-z][a-z0-9_-]{0,47}\Z")
MAX_ARCHIVE = 8_000_000
MAX_MEMBER = 2_000_000
MAX_UNPACKED = 12_000_000


def kind_name(path):
    parts = path.split("/")
    if len(parts) != 2 or parts[0] != "kinds" or not parts[1].endswith(".json"):
        return None
    name = parts[1][:-5]
    return name if KIND_NAME.fullmatch(name) else None


def verify_bundle(raw):
    if not raw or len(raw) > MAX_ARCHIVE:
        raise ValueError("API bundle is empty or too large")
    files = {}
    total = 0
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        for member in archive:
            name = member.name
            if (not member.isfile() or name in files or
                    (name not in REQUIRED and kind_name(name) is None) or
                    member.size > MAX_MEMBER):
                raise ValueError("Unexpected API bundle entry")
            total += member.size
            if total > MAX_UNPACKED:
                raise ValueError("API bundle expands beyond limit")
            stream = archive.extractfile(member)
            if stream is None:
                raise ValueError("Unreadable API bundle entry")
            content = stream.read(MAX_MEMBER + 1)
            if len(content) != member.size:
                raise ValueError("API bundle entry size mismatch")
            files[name] = content
    if not REQUIRED.issubset(files):
        raise ValueError("API bundle is missing required files")
    for name in API_FILES:
        compile(files[name], name, "exec")
    if not isinstance(json.loads(files["openapi-v2.json"]), dict):
        raise ValueError("OpenAPI file must contain a JSON object")
    for name, content in files.items():
        if kind_name(name) and not isinstance(json.loads(content), dict):
            raise ValueError("Kind definition must contain a JSON object")
    return files


def build(output):
    files = {name: (SOURCE / name).read_bytes() for name in REQUIRED}
    kinds_dir = SOURCE / "kinds"
    if kinds_dir.is_dir():
        for path in sorted(kinds_dir.glob("*.json")):
            name = "kinds/" + path.name
            if kind_name(name) is None:
                raise ValueError("Invalid kind definition filename")
            files[name] = path.read_bytes()
    spec = importlib.util.spec_from_file_location("bundle_v2_policy", SOURCE / "v2_policy.py")
    policy = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(policy)
    for name, content in files.items():
        if kind_name(name):
            policy.validate_definition(json.loads(content))
    with io.BytesIO() as buffer:
        with tarfile.open(fileobj=buffer, mode="w:gz") as archive:
            for name in sorted(files):
                info = tarfile.TarInfo(name)
                info.size = len(files[name])
                info.mode = 0o644
                archive.addfile(info, io.BytesIO(files[name]))
        raw = buffer.getvalue()
    verify_bundle(raw)
    Path(output).write_bytes(raw)
    print(f"Built API bundle with {len(files)} files")


def write_atomic(path, content):
    path.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix=".api-deploy-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temp, 0o644)
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def service(command):
    subprocess.run(["/usr/bin/systemctl", command, SERVICE], check=True, timeout=30)


def lookup_service(command):
    subprocess.run(["/usr/bin/systemctl", command, LOOKUP_SERVICE], check=True, timeout=30)


def target_path(name):
    return LOOKUP_TARGET if name == "publication_lookup.py" else TARGET / name


def lookup_healthy():
    import urllib.request
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(20):
        try:
            with opener.open("http://127.0.0.1:18749/healthz", timeout=2) as response:
                if response.status == 200 and json.load(response).get("status") == "ok":
                    lookup_service("is-active")
                    return True
        except (OSError, ValueError, subprocess.CalledProcessError):
            pass
        time.sleep(0.2)
    return False


def healthy():
    import urllib.request
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(20):
        try:
            with opener.open("http://127.0.0.1:18762/api/healthz", timeout=2) as response:
                if response.status == 200 and json.load(response).get("status") == "ok":
                    service("is-active")
                    return True
        except (OSError, ValueError, subprocess.CalledProcessError):
            pass
        time.sleep(1)
    return False


def discovery_ready():
    import urllib.request
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open("http://127.0.0.1:18762/api/v2/discovery/projects?page=1&sort=recent",
                         timeout=15) as response:
            body = json.load(response)
        return (response.status == 200 and isinstance(body.get("items"), list)
                and isinstance(body.get("total"), int))
    except (OSError, ValueError, TypeError, AttributeError):
        return False


def apply_kinds():
    if os.geteuid() == 0:
        raise RuntimeError("Kind policy updates must run as the API service account")
    spec = importlib.util.spec_from_file_location("deployed_v2_policy", TARGET / "v2_policy.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    definitions = []
    directory = TARGET / "kinds"
    if directory.is_dir():
        for path in sorted(directory.glob("*.json")):
            name = path.stem
            if not KIND_NAME.fullmatch(name):
                raise ValueError("Invalid kind name")
            definition = json.loads(path.read_text(encoding="utf-8"))
            module.validate_definition(definition)
            definitions.append((name, definition))
    with sqlite3.connect(POLICY, timeout=15) as db:
        db.execute("BEGIN IMMEDIATE")
        for name, definition in definitions:
            old = db.execute("SELECT definition,version FROM content_kinds WHERE kind=?", (name,)).fetchone()
            encoded = json.dumps(definition, sort_keys=True, separators=(",", ":"))
            if old and old[0] == encoded:
                continue
            if old:
                previous = json.loads(old[0])
                if previous["scope"] != definition["scope"] or previous["public"] != definition["public"]:
                    raise ValueError(f"Scope or visibility changed for {name}")
                for field, rule in previous["fields"].items():
                    if definition["fields"].get(field) != rule:
                        raise ValueError(f"Existing field rule changed for {name}")
                for field, rule in definition["fields"].items():
                    if field not in previous["fields"] and rule["required"]:
                        raise ValueError(f"New required field in {name}")
            version = old[1] + 1 if old else 1
            db.execute("INSERT INTO content_kinds VALUES (?,?,?) ON CONFLICT(kind) "
                       "DO UPDATE SET definition=excluded.definition,version=excluded.version",
                       (name, encoded, version))
            db.execute("INSERT INTO audit(at,operation,subject,before_value,after_value) "
                       "VALUES (datetime('now'),'set_content_kind',?,?,?)",
                       (name, old[0] if old else None, encoded))
        db.commit()
        for name, definition in definitions:
            row = db.execute("SELECT definition FROM content_kinds WHERE kind=?", (name,)).fetchone()
            if not row or json.loads(row[0]) != definition:
                raise RuntimeError(f"Kind registration check failed for {name}")


def serve():
    import fcntl
    if os.geteuid() != 0:
        raise RuntimeError("Deployment receiver requires root")
    raw = sys.stdin.buffer.read(MAX_ARCHIVE + 1)
    files = verify_bundle(raw)
    if not TARGET.is_dir() or not POLICY.is_file():
        raise RuntimeError("API installation or policy database is missing")
    lock_path = Path("/run/lock/clovercode-api-deploy.lock")
    with lock_path.open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        service("is-active")
        original = {name: target_path(name).read_bytes() if target_path(name).is_file() else None
                    for name in files}
        changed = []
        try:
            for name, content in files.items():
                if original[name] != content:
                    write_atomic(target_path(name), content)
                    changed.append(name)
            if "publication_lookup.py" in changed:
                lookup_service("restart")
                if not lookup_healthy():
                    raise RuntimeError("Permission lookup health check failed after restart")
            service("restart")
            if not healthy() or not discovery_ready():
                raise RuntimeError("API readiness check failed after restart")
            subprocess.run([
                "/usr/sbin/runuser", "-u", "community-api", "--",
                "/usr/bin/python3", "-I", "/usr/local/sbin/clovercode-api-deploy",
                "apply-kinds",
            ], check=True, timeout=30)
        except Exception:
            for name in changed:
                if original[name] is None:
                    target_path(name).unlink(missing_ok=True)
                else:
                    write_atomic(target_path(name), original[name])
            if "publication_lookup.py" in changed:
                lookup_service("restart")
                if not lookup_healthy():
                    raise RuntimeError("Permission lookup rollback failed health check")
            service("restart")
            if not healthy():
                raise RuntimeError("API rollback also failed health check")
            raise
    print("API deployment passed health check; contract and kind definitions updated")
    print("Bundle SHA-256: " + hashlib.sha256(raw).hexdigest())


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "build":
        build(sys.argv[2])
    elif len(sys.argv) == 3 and sys.argv[1] == "verify":
        verify_bundle(Path(sys.argv[2]).read_bytes())
        print("API bundle verified")
    elif len(sys.argv) == 2 and sys.argv[1] == "serve":
        serve()
    elif len(sys.argv) == 2 and sys.argv[1] == "apply-kinds":
        apply_kinds()
    else:
        raise SystemExit("Usage: deploy.py build|verify <bundle> OR serve|apply-kinds")


if __name__ == "__main__":
    main()
