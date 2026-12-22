"""V2 Seaweed writes obey operator changes and count public images."""

import io
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch
import unittest
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import community as api
import v2_images
import v2_policy

with patch.dict(os.environ, {"BRIDGE_HOME": tempfile.gettempdir(),
                              "BRIDGE_SOURCE": tempfile.gettempdir(),
                              "CREDENTIALS_DIRECTORY": tempfile.gettempdir()}):
    import bridge


class Gateway:
    def __init__(self):
        self.data = {}

    def object(self, method, oid, data=None, media=None):
        if method == "PUT":
            self.data[oid] = data
            return b""
        if method == "GET":
            return self.data[oid]
        if method == "DELETE":
            self.data.pop(oid, None)


class Images:
    def __init__(self):
        self.used = (0, 0)

    def usage(self, _owner):
        return self.used


class LiveQuotaTests(unittest.TestCase):
    def test_object_and_image_limits_change_without_recreating_index(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            policy = v2_policy.PolicyStore(root / "policy.sqlite")
            images = Images()
            prior = (bridge.HOME, bridge.PRIMARY, v2_policy.ACTIVE, v2_images.IMAGE_STORE)
            bridge.HOME, bridge.PRIMARY = root, True
            v2_policy.ACTIVE, v2_images.IMAGE_STORE = policy, images
            index = bridge.Index(None, Gateway())
            user = str(uuid.uuid4())
            try:
                policy.set_limit("global", "quota_bytes", 8)
                policy.set_limit("global", "max_objects", 2)
                policy.set_limit("global", "max_object_bytes", 8)
                images.used = (3, 1)
                index.put(user, Path("one"), io.BytesIO(b"1234"), 4)
                with self.assertRaises(api.ApiError) as count_error:
                    index.put(user, Path("two"), io.BytesIO(b"x"), 1)
                self.assertEqual(count_error.exception.status, 409)
                policy.set_limit("global", "max_objects", 3)
                with self.assertRaises(api.ApiError) as quota_error:
                    index.put(user, Path("two"), io.BytesIO(b"12"), 2)
                self.assertEqual(quota_error.exception.status, 413)
                policy.set_limit("global", "quota_bytes", 20)
                index.put(user, Path("two"), io.BytesIO(b"12"), 2)
                policy.set_limit("global", "max_object_bytes", 1)
                self.assertEqual(index.get(user, Path("one"))[0].read_bytes(), b"1234")
                with self.assertRaises(api.ApiError):
                    index.put(user, Path("one"), io.BytesIO(b"12"), 2)
            finally:
                index.db.close()
                bridge.HOME, bridge.PRIMARY, v2_policy.ACTIVE, v2_images.IMAGE_STORE = prior
