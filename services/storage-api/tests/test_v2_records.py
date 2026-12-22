"""V2 tables extend the existing V1 object index without rewriting it."""

import os
from contextlib import closing
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from v2_records import configured_store


class SharedIndexTests(unittest.TestCase):
    def test_old_notification_rows_survive_schema_upgrade(self):
        with tempfile.TemporaryDirectory() as directory:
            index = Path(directory) / "index.sqlite"
            with closing(sqlite3.connect(index)) as db:
                db.execute("""CREATE TABLE notifications (
                  id TEXT PRIMARY KEY, recipient_id TEXT NOT NULL, actor_id TEXT NOT NULL,
                  project_id TEXT NOT NULL, comment_id TEXT,
                  notification_type TEXT NOT NULL CHECK(notification_type IN
                    ('comment','reply','mention','contributor_invite')),
                  source_id TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT,
                  UNIQUE(recipient_id,source_id))""")
                db.execute("INSERT INTO notifications VALUES (?,?,?,?,?,?,?,?,?)",
                           ("n1", "r1", "a1", "p1", None, "contributor_invite",
                            "invite:p1:r1", "2026-12-01T00:00:00Z", None))
                db.commit()
            with patch.dict(os.environ, {"BRIDGE_HOME": directory}):
                records = configured_store()
            try:
                old = records.db.execute("SELECT * FROM notifications WHERE id='n1'").fetchone()
                self.assertEqual(old["notification_type"], "contributor_invite")
                records.db.execute("INSERT INTO notifications "
                                   "(id,recipient_id,actor_id,profile_post_id,notification_type,"
                                   "source_id,created_at) VALUES (?,?,?,?,?,?,?)",
                                   ("n2", "r1", "a1", "post1", "profile_post",
                                    "profile_post:post1", "2026-12-02T00:00:00Z"))
                self.assertEqual(records.db.execute("SELECT COUNT(*) FROM notifications")
                                 .fetchone()[0], 2)
            finally:
                records.db.close()

    def test_existing_v1_object_survives_v2_record_initialization(self):
        with tempfile.TemporaryDirectory() as directory:
            index = Path(directory) / "index.sqlite"
            with closing(sqlite3.connect(index)) as db:
                with db:
                    db.execute("CREATE TABLE files(owner TEXT, path TEXT, oid TEXT)")
                    db.execute("INSERT INTO files VALUES (?, ?, ?)",
                               ("owner", "projects/example/code.json", "object-id"))

            with patch.dict(os.environ, {"BRIDGE_HOME": directory}):
                records = configured_store()
            try:
                self.assertEqual(records.path, index)
                records.db.execute("INSERT INTO profile_content VALUES (?, ?)",
                                   ("owner", "About me"))
                self.assertEqual(
                    tuple(records.db.execute("SELECT * FROM files").fetchone()),
                    ("owner", "projects/example/code.json", "object-id"),
                )
            finally:
                records.db.close()

            with closing(sqlite3.connect(index)) as db:
                self.assertEqual(db.execute("SELECT bio FROM profile_content").fetchone()[0],
                                 "About me")
                self.assertEqual(db.execute("SELECT COUNT(*) FROM files").fetchone()[0], 1)
