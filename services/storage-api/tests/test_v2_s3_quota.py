"""Legacy signed image uploads cannot bypass V2's live allocation."""

import importlib.util
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from unittest.mock import patch
import unittest
import uuid

from botocore.exceptions import ClientError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from v2_policy import PolicyStore


class FakeS3:
    def list_objects_v2(self, **request):
        return {"Contents": [{"Size": 3}] if request["Prefix"].startswith("thumbnails/") else []}

    def head_object(self, **_request):
        raise ClientError({"Error": {"Code": "404"},
                           "ResponseMetadata": {"HTTPStatusCode": 404}}, "HeadObject")


class GatewayQuotaTests(unittest.TestCase):
    def test_signed_legacy_put_uses_current_policy(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "s3").write_text(json.dumps({"access_key": "test", "secret_key": "test"}))
            user = str(uuid.uuid4())
            with closing(sqlite3.connect(root / "index.sqlite")) as db:
                db.execute("CREATE TABLE files(owner TEXT,size INTEGER)")
                db.execute("INSERT INTO files VALUES (?,?)", (user, 4))
                db.commit()
            policy = PolicyStore(root / "policy.sqlite")
            policy.set_limit("global", "quota_bytes", 8)
            policy.set_limit("global", "max_objects", 2)
            env = {"PUBLIC_S3_HOST": "example.test", "SEAWEED_S3_HOST": "127.0.0.1",
                   "CREDENTIALS_DIRECTORY": directory, "V2_POLICY_DB": str(root / "policy.sqlite")}
            path = Path(__file__).resolve().parents[1] / "seaweed_s3_compat.py"
            spec = importlib.util.spec_from_file_location("s3_quota_test_module", path)
            module = importlib.util.module_from_spec(spec)
            with patch.dict(os.environ, env), patch("boto3.client", return_value=FakeS3()):
                spec.loader.exec_module(module)
            key = f"thumbnails/{user}/{uuid.uuid4()}.png"
            with module.POLICY.write_guard():
                with self.assertRaises(OverflowError):
                    module.check_image_write(key, 2)
            policy.set_limit("global", "quota_bytes", 20)
            with module.POLICY.write_guard():
                with self.assertRaises(OverflowError):
                    module.check_image_write(key, 2)
            policy.set_limit("global", "max_objects", 3)
            with module.POLICY.write_guard():
                module.check_image_write(key, 2)
            policy.set_method("images", "PUT", False)
            with module.POLICY.write_guard():
                with self.assertRaises(ValueError):
                    module.check_image_write(key, 2)
            policy.set_method("images", "GET", False)
            class Request:
                headers = {"Host": "example.test"}
                path = "/khan-community/" + key
                command = "GET"
                status = None

                def reply(self, status):
                    self.status = status

                def handle_image(self, _key):
                    raise AssertionError("Disabled read reached storage")

            request = Request()
            module.Handler.dispatch(request)
            self.assertEqual(request.status, 405)
