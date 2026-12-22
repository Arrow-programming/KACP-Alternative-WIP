"""Transactional local record store for V2 community data.

The new tables extend a copy of the V1 object index. Existing object rows need
no migration; historical Supabase rows remain readable through website fallback.
"""

from contextlib import contextmanager
import os
from pathlib import Path
import sqlite3
import threading


SCHEMA = """
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, author_id TEXT NOT NULL,
  parent_id TEXT REFERENCES comments(id), category TEXT NOT NULL
    CHECK(category IN ('questions','help','tips','thanks')),
  body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted_at TEXT, is_pinned INTEGER NOT NULL DEFAULT 0,
  pinned_at TEXT, legacy_parent_id TEXT
);
CREATE INDEX IF NOT EXISTS comments_project_page
  ON comments(project_id,category,created_at,id);
CREATE TABLE IF NOT EXISTS project_votes (
  project_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY(project_id,user_id)
);
CREATE TABLE IF NOT EXISTS comment_votes (
  comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL, value INTEGER NOT NULL CHECK(value IN (-1,1)),
  created_at TEXT NOT NULL, PRIMARY KEY(comment_id,user_id)
);
CREATE TABLE IF NOT EXISTS favorites (
  project_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY(project_id,user_id)
);
CREATE INDEX IF NOT EXISTS favorites_user_page
  ON favorites(user_id,created_at DESC,project_id DESC);
CREATE TABLE IF NOT EXISTS subscriptions (
  profile_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY(profile_id,user_id)
);
CREATE INDEX IF NOT EXISTS subscriptions_user_page
  ON subscriptions(user_id,created_at DESC,profile_id DESC);
CREATE TABLE IF NOT EXISTS profile_content (
  user_id TEXT PRIMARY KEY, bio TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS profile_posts (
  id TEXT PRIMARY KEY, author_id TEXT NOT NULL, body TEXT NOT NULL,
  created_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS profile_posts_author_page
  ON profile_posts(author_id,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, recipient_id TEXT NOT NULL, actor_id TEXT NOT NULL,
  project_id TEXT, comment_id TEXT, profile_post_id TEXT,
  notification_type TEXT NOT NULL
    CHECK(notification_type IN ('comment','reply','mention','contributor_invite',
                                'new_program','profile_post')),
  source_id TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT,
  UNIQUE(recipient_id,source_id)
);
CREATE INDEX IF NOT EXISTS notifications_user_page
  ON notifications(recipient_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS notifications_unread
  ON notifications(recipient_id) WHERE read_at IS NULL;
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL, target_type TEXT NOT NULL,
  target_id TEXT NOT NULL, reason TEXT NOT NULL, notes TEXT,
  status TEXT NOT NULL CHECK(status IN ('unresolved','resolved')),
  created_at TEXT NOT NULL, resolved_by TEXT, resolved_at TEXT, resolution TEXT
);
CREATE INDEX IF NOT EXISTS reports_page ON reports(status,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS idempotency (
  actor_id TEXT NOT NULL, key TEXT NOT NULL, method TEXT NOT NULL,
  path TEXT NOT NULL, body_sha256 TEXT NOT NULL, response BLOB NOT NULL,
  status INTEGER NOT NULL, created_at TEXT NOT NULL,
  PRIMARY KEY(actor_id,key)
);
CREATE TABLE IF NOT EXISTS used_image_tickets (
  upload_id TEXT PRIMARY KEY, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS content_records (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner_id TEXT NOT NULL,
  project_id TEXT, payload TEXT NOT NULL, definition_version INTEGER NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS content_records_user_page
  ON content_records(kind,owner_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS content_records_project_page
  ON content_records(kind,project_id,created_at DESC,id DESC);
"""


class RecordStore:
    def __init__(self, path):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self.lock = threading.RLock()
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None, timeout=15)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.execute("PRAGMA busy_timeout=15000")
        self.db.executescript(SCHEMA)
        self._migrate_comments()
        self._migrate_notifications()
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass

    def _migrate_comments(self):
        columns = {row['name'] for row in self.db.execute('PRAGMA table_info(comments)')}
        if 'is_pinned' not in columns:
            self.db.execute('ALTER TABLE comments ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0')
        if 'pinned_at' not in columns:
            self.db.execute('ALTER TABLE comments ADD COLUMN pinned_at TEXT')
        if 'legacy_parent_id' not in columns:
            self.db.execute('ALTER TABLE comments ADD COLUMN legacy_parent_id TEXT')

    def _migrate_notifications(self):
        schema = self.db.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='notifications'"
        ).fetchone()[0]
        if 'profile_post_id' in schema and "'new_program'" in schema:
            return
        self.db.execute('BEGIN IMMEDIATE')
        try:
            self.db.execute('ALTER TABLE notifications RENAME TO notifications_old')
            self.db.execute('''CREATE TABLE notifications (
              id TEXT PRIMARY KEY, recipient_id TEXT NOT NULL,
              actor_id TEXT NOT NULL, project_id TEXT, comment_id TEXT,
              profile_post_id TEXT, notification_type TEXT NOT NULL
                CHECK(notification_type IN ('comment','reply','mention',
                  'contributor_invite','new_program','profile_post')),
              source_id TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT,
              UNIQUE(recipient_id,source_id))''')
            self.db.execute('''INSERT INTO notifications
              (id,recipient_id,actor_id,project_id,comment_id,notification_type,
               source_id,created_at,read_at)
              SELECT id,recipient_id,actor_id,project_id,comment_id,
                     notification_type,source_id,created_at,read_at
              FROM notifications_old''')
            self.db.execute('DROP TABLE notifications_old')
            self.db.execute('''CREATE INDEX IF NOT EXISTS notifications_user_page
              ON notifications(recipient_id,created_at DESC,id DESC)''')
            self.db.execute('''CREATE INDEX IF NOT EXISTS notifications_unread
              ON notifications(recipient_id) WHERE read_at IS NULL''')
        except BaseException:
            self.db.rollback()
            raise
        else:
            self.db.commit()

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
            except BaseException:
                self.db.rollback()
                raise
            else:
                self.db.commit()

    def read(self, sql, args=()):
        with self.lock:
            return self.db.execute(sql, args).fetchall()

    def one(self, sql, args=()):
        with self.lock:
            return self.db.execute(sql, args).fetchone()

    def backup(self, target):
        target = Path(target)
        target.parent.mkdir(parents=True, exist_ok=True)
        with self.lock:
            with sqlite3.connect(target) as output:
                self.db.backup(output)
        try:
            os.chmod(target, 0o600)
        except OSError:
            pass


def configured_store():
    root = os.environ.get("BRIDGE_HOME", "")
    if not root:
        raise RuntimeError("BRIDGE_HOME is required for V2 records")
    return RecordStore(Path(root) / "index.sqlite")
