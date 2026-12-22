"""Live policy changes must be visible to an already running API instance."""

from pathlib import Path
import sys
import tempfile
import unittest
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from v2_policy import PolicyStore


DEFINITION = {
    "scope": "user", "public": True,
    "fields": {"title": {"type": "string", "required": True, "maxLength": 100}},
    "maxBytes": 2048, "maxPerUser": 20,
    "methods": ["GET", "POST", "PATCH", "DELETE"],
}


class PolicyTests(unittest.TestCase):
    def test_changes_cross_connections_without_restart(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "policy.sqlite"
            running = PolicyStore(path)
            operator = PolicyStore(path)
            user = str(uuid.uuid4())
            other = str(uuid.uuid4())
            operator.set_limit("global", "quota_bytes", 200_000_000)
            self.assertEqual(running.effective(user)["quota_bytes"], 200_000_000)
            operator.set_limit("user:" + user, "quota_bytes", 300_000_000)
            self.assertEqual(running.effective(user)["quota_bytes"], 300_000_000)
            self.assertEqual(running.effective(other)["quota_bytes"], 200_000_000)
            operator.clear_limit("user:" + user, "quota_bytes")
            self.assertEqual(running.effective(user)["quota_bytes"], 200_000_000)
            operator.set_method("subscription", "PUT", False)
            self.assertFalse(running.method_allowed("subscription", "PUT"))
            operator.set_method("subscription", "PUT", True)
            self.assertTrue(running.method_allowed("subscription", "PUT"))

    def test_content_definition_updates_only_add_optional_fields(self):
        with tempfile.TemporaryDirectory() as directory:
            running = PolicyStore(Path(directory) / "policy.sqlite")
            operator = PolicyStore(running.path)
            operator.set_content_kind("lesson_note", DEFINITION)
            self.assertEqual(running.content_kind("lesson_note")["version"], 1)
            changed = {**DEFINITION, "fields": {**DEFINITION["fields"],
                "description": {"type": "string", "required": False, "maxLength": 500}}}
            operator.set_content_kind("lesson_note", changed)
            self.assertEqual(running.content_kind("lesson_note")["version"], 2)
            invalid = {**changed, "fields": {**changed["fields"],
                "mandatory": {"type": "boolean", "required": True, "maxLength": None}}}
            with self.assertRaises(ValueError):
                operator.set_content_kind("lesson_note", invalid)


if __name__ == "__main__":
    unittest.main()
