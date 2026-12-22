#!/usr/bin/env python3
from __future__ import annotations

import base64
import hashlib
import io
import importlib.util
import json
import os
import secrets
import sys
import tempfile
import time
import unittest
import uuid
from pathlib import Path

# Supply harmless test values so importing the module does not require production config.
os.environ.setdefault("SUPABASE_ISSUER", "https://example.supabase.co/auth/v1")
os.environ.setdefault("SUPABASE_AUDIENCE", "authenticated")
os.environ.setdefault("SUPABASE_JWT_KID", "test-key")
os.environ.setdefault("SUPABASE_JWT_X", "axfR8uEsQkf4vOblY6RA8ncDfYEt6zOg9KE5RdiYwpY")
os.environ.setdefault("SUPABASE_JWT_Y", "T-NC4v4af5uO5-tKfA-eFivOM1drMV7Oy7ZAaDe_UfU")

spec = importlib.util.spec_from_file_location(
    "community_storage_test_module", Path(__file__).resolve().parents[1] / "community.py"
)
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)
namespace = vars(module)


P256_G = namespace["P256_G"]
P256_N = namespace["P256_N"]
scalar_multiply = namespace["scalar_multiply"]


def b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


def sign_token(private: int, claims: dict) -> str:
    header = {"alg": "ES256", "kid": "test-key", "typ": "JWT"}
    encoded = ".".join(
        b64(json.dumps(item, separators=(",", ":")).encode()) for item in (header, claims)
    )
    digest = int.from_bytes(hashlib.sha256(encoded.encode()).digest(), "big")
    while True:
        nonce = secrets.randbelow(P256_N - 1) + 1
        point = scalar_multiply(nonce, P256_G)
        r = point[0] % P256_N
        if not r:
            continue
        s = (pow(nonce, -1, P256_N) * (digest + r * private)) % P256_N
        if s:
            break
    signature = r.to_bytes(32, "big") + s.to_bytes(32, "big")
    return f"{encoded}.{b64(signature)}"


class StorageTests(unittest.TestCase):
    def test_users_are_isolated_and_quota_is_enforced(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            storage = namespace["Storage"](root / "objects", root / "tmp", 20, 4)
            alice = str(uuid.uuid4())
            bob = str(uuid.uuid4())
            path = namespace["safe_relative_path"]("projects/demo.json")

            storage.put(alice, path, io.BytesIO(b"alice"), 5)
            storage.put(bob, path, io.BytesIO(b"bob"), 3)
            self.assertEqual(storage.get(alice, path)[0].read_bytes(), b"alice")
            self.assertEqual(storage.get(bob, path)[0].read_bytes(), b"bob")
            with self.assertRaises(namespace["ApiError"]):
                storage.put(alice, namespace["safe_relative_path"]("too-big"), io.BytesIO(b"x" * 16), 16)

    def test_traversal_is_rejected(self):
        for value in ("../escape", "%2e%2e/escape", "dir\\escape", "/absolute"):
            with self.assertRaises(namespace["ApiError"], msg=value):
                namespace["safe_relative_path"](value)


class PublicImagePathTests(unittest.TestCase):
    def test_only_thumbnail_and_avatar_objects_are_public(self):
        user_id = str(uuid.uuid4())
        for folder in ("thumbnails", "avatars"):
            path = f"/khan-community/{folder}/{user_id}/random-name_1.webp"
            self.assertEqual(namespace["validated_public_image_path"](path), path)

    def test_repositories_and_malformed_image_paths_are_not_public(self):
        user_id = str(uuid.uuid4())
        rejected = (
            f"/khan-community/projects/{user_id}/repo.zip",
            f"/khan-community/thumbnails/{user_id}/repo.zip",
            f"/khan-community/thumbnails/{user_id}/../secret.png",
            "/khan-community/thumbnails/not-a-user/image.png",
            f"/khan-community/thumbnails/{user_id}/nested/image.png",
        )
        for path in rejected:
            self.assertIsNone(namespace["validated_public_image_path"](path), path)


class JwtTests(unittest.TestCase):
    def test_valid_token_and_tamper_rejection(self):
        private = secrets.randbelow(P256_N - 1) + 1
        public = scalar_multiply(private, P256_G)
        namespace["JWT_PUBLIC_POINT"] = public
        namespace["JWT_KID"] = "test-key"
        namespace["JWT_ISSUER"] = "https://example.supabase.co/auth/v1"
        namespace["JWT_AUDIENCE"] = "authenticated"
        user_id = str(uuid.uuid4())
        now = int(time.time())
        token = sign_token(
            private,
            {
                "sub": user_id,
                "iss": namespace["JWT_ISSUER"],
                "aud": "authenticated",
                "iat": now,
                "exp": now + 60,
            },
        )
        self.assertEqual(namespace["verify_jwt"](token, now=now), user_id)
        header, claims, signature = token.split(".")
        changed_signature = bytearray(base64.urlsafe_b64decode(signature + "=="))
        changed_signature[0] ^= 1
        broken = f"{header}.{claims}.{b64(bytes(changed_signature))}"
        with self.assertRaises(namespace["ApiError"]):
            namespace["verify_jwt"](broken, now=now)


if __name__ == "__main__":
    unittest.main(verbosity=2)
