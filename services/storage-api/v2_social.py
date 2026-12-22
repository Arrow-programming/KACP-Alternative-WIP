"""V2 community routes backed by local transactional records.

Supabase supplies identity, project visibility, ownership and roles. This file
never treats a browser-supplied actor or count as authoritative.
"""

import base64
from datetime import datetime, timezone
import hashlib
import json
import re
import sqlite3
import urllib.parse
import uuid

import community as api
import v2_policy
from v2_permissions import ProjectPermissions
from v2_records import configured_store


RECORDS = None  # Injected in tests; production uses configured_store().
PERMISSIONS = None
ROUTES = [
    (re.compile(r"^/api/v2/projects/([0-9a-fA-F-]{36})/comments$"), "comments"),
    (re.compile(r"^/api/v2/comments/([0-9a-fA-F-]{36})/vote$"), "comment_vote"),
    (re.compile(r"^/api/v2/comments/([0-9a-fA-F-]{36})/pin$"), "comment_pin"),
    (re.compile(r"^/api/v2/comments/([0-9a-fA-F-]{36})$"), "comment"),
    (re.compile(r"^/api/v2/projects/([0-9a-fA-F-]{36})/vote$"), "project_vote"),
    (re.compile(r"^/api/v2/projects/([0-9a-fA-F-]{36})/favorite$"), "favorite"),
    (re.compile(r"^/api/v2/profiles/([0-9a-fA-F-]{36})/subscription$"), "subscription"),
    (re.compile(r"^/api/v2/profiles/([0-9a-fA-F-]{36})/subscribers$"), "subscribers_list"),
    (re.compile(r"^/api/v2/profiles/([0-9a-fA-F-]{36})/content$"), "profile_content"),
    (re.compile(r"^/api/v2/profiles/([0-9a-fA-F-]{36})/posts$"), "profile_posts"),
    (re.compile(r"^/api/v2/me/profile-posts/([0-9a-fA-F-]{36})$"), "profile_post"),
    (re.compile(r"^/api/v2/me/notifications/([0-9a-fA-F-]{36})/read$"), "notification_read"),
    (re.compile(r"^/api/v2/me/invitations/([0-9a-fA-F-]{36})/respond$"), "invitation_respond"),
    (re.compile(r"^/api/v2/projects/([0-9a-fA-F-]{36})/invitations$"), "invitation_create"),
    (re.compile(r"^/api/v2/projects/([0-9a-fA-F-]{36})/notify-published$"), "notify_published"),
    (re.compile(r"^/api/v2/mod/reports/([0-9a-fA-F-]{36})/resolve$"), "report_resolve"),
]
FIXED = {
    "/api/v2/me/favorites": "favorites_list",
    "/api/v2/me/subscriptions": "subscriptions_list",
    "/api/v2/me/profile-content": "profile_content_write",
    "/api/v2/me/profile-posts": "profile_post_create",
    "/api/v2/me/notifications": "notifications_list",
    "/api/v2/me/notifications/unread-count": "notifications_count",
    "/api/v2/me/notifications/mark-read": "notifications_mark_read",
    "/api/v2/reports": "report_create",
    "/api/v2/mod/reports": "reports_list",
}
CATEGORIES = frozenset(("questions", "help", "tips", "thanks"))


def now():
    return datetime.now(timezone.utc).isoformat()


def canonical_uuid(value):
    try:
        result = str(uuid.UUID(value))
    except (TypeError, ValueError):
        raise api.ApiError(400, "Invalid ID") from None
    if result != value.lower():
        raise api.ApiError(400, "Invalid ID")
    return result


def page_cursor(created, item_id):
    raw = json.dumps([created, item_id], separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def decode_cursor(value):
    if not value or len(value) > 512 or not re.fullmatch(r"[A-Za-z0-9_-]+", value):
        raise api.ApiError(400, "Invalid cursor")
    try:
        raw = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
        created, item_id = json.loads(raw)
        datetime.fromisoformat(created)
        canonical_uuid(item_id)
        return created, item_id
    except (ValueError, TypeError, UnicodeDecodeError):
        raise api.ApiError(400, "Invalid cursor") from None


class V2SocialMixin:
    def _social_route(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path in FIXED:
            return FIXED[parsed.path], None, parsed
        for pattern, name in ROUTES:
            match = pattern.fullmatch(parsed.path)
            if match:
                try:
                    return name, canonical_uuid(match.group(1)), parsed
                except api.ApiError:
                    return None, None, parsed
        return None, None, parsed

    @staticmethod
    def _records():
        global RECORDS
        if RECORDS is None:
            RECORDS = configured_store()
        return RECORDS

    @staticmethod
    def _rights():
        return PERMISSIONS or ProjectPermissions()

    def _actor(self):
        user_id = self._user()
        return user_id, self.headers["Authorization"][7:].strip()

    def _query(self, parsed, allowed):
        try:
            pairs = urllib.parse.parse_qs(parsed.query, strict_parsing=True) if parsed.query else {}
        except ValueError:
            raise api.ApiError(400, "Invalid query") from None
        if set(pairs) - set(allowed) or any(len(values) != 1 for values in pairs.values()):
            raise api.ApiError(400, "Invalid query")
        return {key: value[0] for key, value in pairs.items()}

    def _page(self, parsed, extra=()):
        query = self._query(parsed, ("limit", "cursor", *extra))
        try:
            limit = int(query.get("limit", "30"))
        except ValueError:
            raise api.ApiError(400, "Invalid limit") from None
        if not 1 <= limit <= 100:
            raise api.ApiError(400, "Invalid limit")
        cursor = decode_cursor(query["cursor"]) if "cursor" in query else None
        return limit, cursor, query

    def _body(self, max_bytes=8192):
        if v2_policy.ACTIVE:
            max_bytes = min(max_bytes, v2_policy.limits(self._user())["max_record_bytes"])
        if self.headers.get("Transfer-Encoding"):
            raise api.ApiError(411, "Content-Length required")
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise api.ApiError(411, "Content-Length required") from None
        if not 0 < length <= max_bytes:
            raise api.ApiError(413, "Request body too large")
        try:
            body = json.loads(self.rfile.read(length))
        except (UnicodeDecodeError, ValueError):
            raise api.ApiError(400, "Invalid JSON") from None
        if not isinstance(body, dict):
            raise api.ApiError(400, "JSON object required")
        return body

    @staticmethod
    def _fields(body, required, optional=()):
        if not set(required).issubset(body) or set(body) - set(required) - set(optional):
            raise api.ApiError(400, "Invalid fields")

    @staticmethod
    def _check_record_growth(db, actor):
        if not v2_policy.ACTIVE:
            return
        count = db.execute("""SELECT
          (SELECT COUNT(*) FROM comments WHERE author_id=? AND deleted_at IS NULL)+
          (SELECT COUNT(*) FROM project_votes WHERE user_id=?)+
          (SELECT COUNT(*) FROM comment_votes WHERE user_id=?)+
          (SELECT COUNT(*) FROM favorites WHERE user_id=?)+
          (SELECT COUNT(*) FROM subscriptions WHERE user_id=?)+
          (SELECT COUNT(*) FROM profile_posts WHERE author_id=? AND deleted_at IS NULL)+
          (SELECT COUNT(*) FROM reports WHERE reporter_id=?)+
          (SELECT COUNT(*) FROM profile_content WHERE user_id=?)+
          (SELECT COUNT(*) FROM content_records WHERE owner_id=? AND deleted_at IS NULL)""",
                           (actor,) * 9).fetchone()[0]
        if count >= v2_policy.limits(actor)["max_records"]:
            raise api.ApiError(409, "Record count limit reached")

    @staticmethod
    def _published(project_id, token=None):
        project = (PERMISSIONS or ProjectPermissions()).project(project_id, token)
        if not project["is_published"]:
            raise api.ApiError(404, "Project not found")
        return project

    def _comment(self, db, comment_id):
        row = db.execute("SELECT * FROM comments WHERE id=? AND deleted_at IS NULL", (comment_id,)).fetchone()
        if row is None:
            raise api.ApiError(404, "Comment not found")
        return row

    @staticmethod
    def _comment_json(db, row, viewer=None):
        votes = db.execute(
            "SELECT COALESCE(SUM(value=1),0) up, COALESCE(SUM(value=-1),0) down "
            "FROM comment_votes WHERE comment_id=?", (row["id"],)).fetchone()
        mine = db.execute("SELECT value FROM comment_votes WHERE comment_id=? AND user_id=?",
                          (row["id"], viewer)).fetchone() if viewer else None
        return {
            "id": row["id"], "projectId": row["project_id"],
            "authorId": row["author_id"],
            "parentId": row["parent_id"] or row["legacy_parent_id"],
            "category": row["category"], "body": row["body"],
            "upvotes": votes["up"], "downvotes": votes["down"],
            "viewerVote": mine["value"] if mine else None,
            "isPinned": bool(row["is_pinned"]), "pinnedAt": row["pinned_at"],
            "createdAt": row["created_at"], "updatedAt": row["updated_at"],
        }

    @staticmethod
    def _page_result(rows, limit, convert):
        page = rows[:limit]
        return {"items": [convert(row) for row in page],
                "nextCursor": page_cursor(page[-1]["created_at"], page[-1]["id"])
                if len(rows) > limit else None}

    def _social_get(self, route, item_id, parsed):
        store = self._records()
        rights = self._rights()
        viewer = None
        token = None
        auth = self.headers.get("Authorization", "")
        if auth:
            viewer, token = self._actor()
        db = store.db
        if route == "comments":
            rights.can_read(item_id, viewer, token)
            limit, cursor, query = self._page(parsed, ("category",))
            category = query.get("category")
            if category and category not in CATEGORIES and category != "tips_thanks":
                raise api.ApiError(400, "Invalid category")
            sql = "SELECT * FROM comments WHERE project_id=? AND deleted_at IS NULL"
            args = [item_id]
            if category == "tips_thanks":
                sql += " AND category IN ('tips','thanks')"
            elif category:
                sql += " AND category=?"
                args.append(category)
            if cursor:
                sql += " AND (created_at,id) > (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at,id LIMIT ?"
            args.append(limit + 1)
            with store.lock:
                rows = db.execute(sql, args).fetchall()
                result = self._page_result(rows, limit,
                                           lambda row: self._comment_json(db, row, viewer))
            return result
        if route == "project_vote":
            self._query(parsed, ())
            project = self._published(item_id, token)
            count = project["vote_count"] + store.one(
                "SELECT COUNT(*) n FROM project_votes WHERE project_id=?", (item_id,))["n"]
            mine = (bool(store.one("SELECT 1 FROM project_votes WHERE project_id=? AND user_id=?",
                                   (item_id, viewer)))
                    or rights.legacy_project_vote(item_id, viewer, token)) if viewer else None
            return {"count": count, "viewerVoted": mine}
        if route == "favorite":
            self._query(parsed, ())
            if not viewer:
                raise api.ApiError(401, "Bearer access token required")
            rights.can_read(item_id, viewer, token)
            mine = bool(store.one("SELECT 1 FROM favorites WHERE project_id=? AND user_id=?",
                                  (item_id, viewer)))
            return {"viewerFavorite": mine}
        if route == "favorites_list":
            if not viewer:
                raise api.ApiError(401, "Bearer access token required")
            limit, cursor, _ = self._page(parsed)
            sql = "SELECT project_id id,created_at FROM favorites WHERE user_id=?"
            args = [viewer]
            if cursor:
                sql += " AND (created_at,project_id) < (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at DESC,project_id DESC LIMIT ?"
            args.append(limit + 1)
            rows = store.read(sql, args)
            result = self._page_result(rows, limit,
                                       lambda row: {"projectId": row["id"], "createdAt": row["created_at"]})
            return result
        if route == "subscription":
            self._query(parsed, ())
            rights.profile(item_id, token)
            count = rights.legacy_subscription_count(item_id, token) + store.one(
                "SELECT COUNT(*) n FROM subscriptions WHERE profile_id=?", (item_id,))["n"]
            mine = (bool(store.one("SELECT 1 FROM subscriptions WHERE profile_id=? AND user_id=?",
                                   (item_id, viewer)))
                    or rights.legacy_subscription(item_id, viewer, token)) if viewer else None
            return {"subscriberCount": count, "viewerSubscribed": mine}
        if route == "subscriptions_list":
            if not viewer:
                raise api.ApiError(401, "Bearer access token required")
            limit, cursor, _ = self._page(parsed)
            sql = "SELECT profile_id id,created_at FROM subscriptions WHERE user_id=?"
            args = [viewer]
            if cursor:
                sql += " AND (created_at,profile_id) < (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at DESC,profile_id DESC LIMIT ?"
            args.append(limit + 1)
            rows = store.read(sql, args)
            return self._page_result(rows, limit,
                                     lambda row: {"profileId": row["id"], "createdAt": row["created_at"]})
        if route == "subscribers_list":
            if viewer != item_id:
                raise api.ApiError(403, "Subscriber list requires profile owner")
            limit, cursor, _ = self._page(parsed)
            sql = "SELECT user_id id,created_at FROM subscriptions WHERE profile_id=?"
            args = [item_id]
            if cursor:
                sql += " AND (created_at,user_id) < (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at DESC,user_id DESC LIMIT ?"
            args.append(limit + 1)
            return self._page_result(store.read(sql, args), limit,
                                     lambda row: {"userId": row["id"], "createdAt": row["created_at"]})
        if route == "profile_content":
            self._query(parsed, ())
            rights.profile(item_id, token)
            row = store.one("SELECT bio FROM profile_content WHERE user_id=?", (item_id,))
            return {"bio": row["bio"] if row else "", "hasContent": row is not None}
        if route == "profile_posts":
            rights.profile(item_id, token)
            limit, cursor, _ = self._page(parsed)
            sql = "SELECT * FROM profile_posts WHERE author_id=? AND deleted_at IS NULL"
            args = [item_id]
            if cursor:
                sql += " AND (created_at,id) < (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at DESC,id DESC LIMIT ?"
            args.append(limit + 1)
            rows = store.read(sql, args)
            return self._page_result(rows, limit, self._profile_post_json)
        if route == "notifications_list":
            if not viewer:
                raise api.ApiError(401, "Bearer access token required")
            limit, cursor, _ = self._page(parsed)
            sql = "SELECT * FROM notifications WHERE recipient_id=?"
            args = [viewer]
            if cursor:
                sql += " AND (created_at,id) < (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at DESC,id DESC LIMIT ?"
            args.append(limit + 1)
            with store.lock:
                rows = db.execute(sql, args).fetchall()
                return self._page_result(rows, limit,
                                         lambda row: self._notification_json(row, db))
        if route == "notifications_count":
            self._query(parsed, ())
            if not viewer:
                raise api.ApiError(401, "Bearer access token required")
            count = store.one("SELECT COUNT(*) n FROM notifications WHERE recipient_id=? AND read_at IS NULL",
                              (viewer,))["n"]
            return {"count": count}
        if route == "reports_list":
            if not viewer or not rights.moderator(viewer, token):
                raise api.ApiError(403, "Moderator access required")
            limit, cursor, query = self._page(parsed, ("status",))
            status = query.get("status")
            if status and status not in ("resolved", "unresolved"):
                raise api.ApiError(400, "Invalid status")
            sql = "SELECT * FROM reports WHERE 1=1"
            args = []
            if status:
                sql += " AND status=?"
                args.append(status)
            if cursor:
                sql += " AND (created_at,id) < (?,?)"
                args.extend(cursor)
            sql += " ORDER BY created_at DESC,id DESC LIMIT ?"
            args.append(limit + 1)
            rows = store.read(sql, args)
            return self._page_result(rows, limit, self._report_json)
        raise api.ApiError(404, "Endpoint not found")

    @staticmethod
    def _notification_json(row, db=None):
        comment = (db.execute("SELECT body,category FROM comments WHERE id=? AND deleted_at IS NULL",
                              (row["comment_id"],)).fetchone()
                   if db and row["comment_id"] else None)
        post = (db.execute("SELECT body FROM profile_posts WHERE id=? AND deleted_at IS NULL",
                           (row["profile_post_id"],)).fetchone()
                if db and row["profile_post_id"] else None)
        return {"id": row["id"], "recipientId": row["recipient_id"],
                "actorId": row["actor_id"], "projectId": row["project_id"],
                "commentId": row["comment_id"], "notificationType": row["notification_type"],
                "profilePostId": row["profile_post_id"],
                "createdAt": row["created_at"], "readAt": row["read_at"],
                "commentExcerpt": comment["body"][:200] if comment else None,
                "commentCategory": comment["category"] if comment else None,
                "profilePostExcerpt": post["body"][:200] if post else None}

    @staticmethod
    def _profile_post_json(row):
        return {"id": row["id"], "authorId": row["author_id"],
                "body": row["body"], "createdAt": row["created_at"]}

    @staticmethod
    def _report_json(row):
        return {"id": row["id"], "reporterId": row["reporter_id"],
                "targetType": row["target_type"], "targetId": row["target_id"],
                "reason": row["reason"], "notes": row["notes"], "status": row["status"],
                "createdAt": row["created_at"], "resolvedBy": row["resolved_by"],
                "resolvedAt": row["resolved_at"], "resolution": row["resolution"]}

    def _handle_get(self, include_body):
        route, item_id, parsed = self._social_route()
        if route is None:
            if parsed.path.startswith("/api/v2/"):
                return self._v2_error(api.ApiError(404, "Endpoint not found"))
            return super()._handle_get(include_body)
        try:
            self._check_origin()
            if not include_body:
                raise api.ApiError(405, "Method not allowed")
            return self._json(200, self._social_get(route, item_id, parsed))
        except api.ApiError as error:
            self._v2_error(error)

    def _social_post(self, db, route, item_id, actor, token, body):
        rights = self._rights()
        stamp = now()
        if route == "comments":
            self._fields(body, ("body", "category"), ("parentId",))
            project = self._published(item_id, token)
            text = body["body"].strip() if isinstance(body["body"], str) else ""
            category = body["category"]
            if not text or len(text) > 5000 or not isinstance(category, str) or category not in CATEGORIES:
                raise api.ApiError(400, "Invalid comment")
            parent_id = body.get("parentId")
            parent = None
            legacy_parent = None
            if parent_id is not None:
                parent_id = canonical_uuid(parent_id)
                parent = db.execute("SELECT * FROM comments WHERE id=? AND deleted_at IS NULL",
                                    (parent_id,)).fetchone()
                if parent is None:
                    legacy_parent = rights.legacy_comment(parent_id, token)
                    if legacy_parent is None:
                        raise api.ApiError(404, "Parent comment not found")
                reference = parent or legacy_parent
                if reference["project_id"] != item_id or reference["category"] != category:
                    raise api.ApiError(400, "Reply must match project and category")
            comment_id = str(uuid.uuid4())
            self._check_record_growth(db, actor)
            db.execute("INSERT INTO comments "
                       "(id,project_id,author_id,parent_id,legacy_parent_id,category,body,created_at,updated_at) "
                       "VALUES (?,?,?,?,?,?,?,?,?)",
                       (comment_id, item_id, actor, parent_id if parent else None,
                        parent_id if legacy_parent else None, category, text, stamp, stamp))
            recipients = {}
            if project["author_id"] != actor:
                recipients[project["author_id"]] = "comment"
            if parent is not None:
                root = parent
                while root["parent_id"] is not None:
                    root = self._comment(db, root["parent_id"])
                thread = db.execute(
                    "WITH RECURSIVE tree(id) AS (SELECT id FROM comments WHERE id=? "
                    "UNION ALL SELECT c.id FROM comments c JOIN tree t ON c.parent_id=t.id) "
                    "SELECT DISTINCT author_id FROM comments WHERE id IN (SELECT id FROM tree)",
                    (root["id"],)).fetchall()
                for person in thread:
                    if person["author_id"] != actor:
                        recipients[person["author_id"]] = "reply"
            if legacy_parent is not None and legacy_parent["author_id"] != actor:
                recipients[legacy_parent["author_id"]] = "reply"
            mentions = set(re.findall(r"(?<![A-Za-z0-9_])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])", text))
            if len(mentions) > 10:
                raise api.ApiError(400, "Too many mentions")
            for username in mentions:
                mentioned = rights.profile_by_username(username, token)
                if mentioned and mentioned != actor:
                    recipients[mentioned] = "mention"
            for recipient, notification_type in recipients.items():
                db.execute("INSERT OR IGNORE INTO notifications "
                           "(id,recipient_id,actor_id,project_id,comment_id,"
                           "notification_type,source_id,created_at,read_at) "
                           "VALUES (?,?,?,?,?,?,?,?,?)",
                           (str(uuid.uuid4()), recipient, actor, item_id, comment_id,
                            notification_type, "comment:" + comment_id, stamp, None))
            row = self._comment(db, comment_id)
            return 201, self._comment_json(db, row, actor), "/api/v2/comments/" + comment_id
        if route == "profile_post_create":
            self._fields(body, ("body",))
            text = body["body"].strip() if isinstance(body["body"], str) else ""
            if not 1 <= len(text) <= 500:
                raise api.ApiError(400, "Invalid profile post")
            post_id = str(uuid.uuid4())
            self._check_record_growth(db, actor)
            db.execute("INSERT INTO profile_posts VALUES (?,?,?,?,NULL)",
                       (post_id, actor, text, stamp))
            recipients = db.execute("SELECT user_id FROM subscriptions WHERE profile_id=?",
                                    (actor,)).fetchall()
            for recipient in recipients:
                db.execute("INSERT OR IGNORE INTO notifications "
                           "(id,recipient_id,actor_id,profile_post_id,notification_type,"
                           "source_id,created_at) VALUES (?,?,?,?,?,?,?)",
                           (str(uuid.uuid4()), recipient["user_id"], actor, post_id,
                            "profile_post", "profile_post:" + post_id, stamp))
            row = db.execute("SELECT * FROM profile_posts WHERE id=?", (post_id,)).fetchone()
            return 201, self._profile_post_json(row), "/api/v2/me/profile-posts/" + post_id
        if route == "notify_published":
            self._fields(body, ())
            project = rights.project(item_id, token)
            if project["author_id"] != actor or not project["is_published"]:
                raise api.ApiError(403, "Published project owner required")
            recipients = db.execute("SELECT user_id FROM subscriptions WHERE profile_id=?",
                                    (actor,)).fetchall()
            for recipient in recipients:
                db.execute("INSERT OR IGNORE INTO notifications "
                           "(id,recipient_id,actor_id,project_id,notification_type,source_id,created_at) "
                           "VALUES (?,?,?,?,?,?,?)",
                           (str(uuid.uuid4()), recipient["user_id"], actor, item_id,
                            "new_program", "published:" + item_id, stamp))
            return 200, {"notifiedCount": len(recipients)}, None
        if route == "notifications_mark_read":
            self._fields(body, ("excludeInvites",))
            if type(body["excludeInvites"]) is not bool:
                raise api.ApiError(400, "Invalid fields")
            sql = "UPDATE notifications SET read_at=? WHERE recipient_id=? AND read_at IS NULL"
            if body["excludeInvites"]:
                sql += " AND notification_type<>'contributor_invite'"
            result = db.execute(sql, (stamp, actor))
            return 200, {"updatedCount": result.rowcount}, None
        if route == "invitation_create":
            self._fields(body, ("recipientId",))
            recipient = canonical_uuid(body["recipientId"])
            project = rights.can_delete(item_id, actor, token)
            rights.profile(recipient, token)
            if recipient == actor or rights.contributor(item_id, recipient, token):
                raise api.ApiError(409, "Already a contributor")
            source_id = "invite:" + item_id + ":" + recipient
            existing = db.execute("SELECT id FROM notifications WHERE recipient_id=? AND source_id=?",
                                  (recipient, source_id)).fetchone()
            if existing:
                raise api.ApiError(409, "Invitation already exists")
            notification_id = str(uuid.uuid4())
            db.execute("INSERT INTO notifications "
                       "(id,recipient_id,actor_id,project_id,comment_id,"
                       "notification_type,source_id,created_at,read_at) "
                       "VALUES (?,?,?,?,?,?,?,?,?)",
                       (notification_id, recipient, actor, item_id, None,
                        "contributor_invite", source_id, stamp, None))
            row = db.execute("SELECT * FROM notifications WHERE id=?", (notification_id,)).fetchone()
            return 201, self._notification_json(row), "/api/v2/me/notifications/" + notification_id
        if route == "invitation_respond":
            self._fields(body, ("accept",))
            if type(body["accept"]) is not bool:
                raise api.ApiError(400, "Invalid fields")
            row = db.execute("SELECT * FROM notifications WHERE id=? AND recipient_id=? "
                             "AND notification_type='contributor_invite'", (item_id, actor)).fetchone()
            if row is None:
                raise api.ApiError(404, "Invitation not found")
            if row["read_at"] is not None:
                raise api.ApiError(409, "Invitation already answered")
            if body["accept"]:
                rights.project(row["project_id"], token)
                rights.accept_contributor(row["project_id"], actor, token)
            db.execute("UPDATE notifications SET read_at=? WHERE id=?", (stamp, item_id))
            return 200, {"notificationId": item_id,
                         "accepted": body["accept"], "readAt": stamp}, None
        if route == "report_create":
            self._fields(body, ("targetType", "targetId", "reason"), ("notes",))
            target_type, target_id = body["targetType"], canonical_uuid(body["targetId"])
            reason = body["reason"].strip() if isinstance(body["reason"], str) else ""
            notes = body.get("notes", "")
            if target_type not in ("program", "user", "comment") or not 1 <= len(reason) <= 100 or not isinstance(notes, str) or len(notes) > 5000:
                raise api.ApiError(400, "Invalid report")
            if target_type == "program":
                rights.project(target_id, token)
            elif target_type == "user":
                rights.profile(target_id, token)
            else:
                self._comment(db, target_id)
            report_id = str(uuid.uuid4())
            self._check_record_growth(db, actor)
            db.execute("INSERT INTO reports VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                       (report_id, actor, target_type, target_id, reason, notes,
                        "unresolved", stamp, None, None, None))
            row = db.execute("SELECT * FROM reports WHERE id=?", (report_id,)).fetchone()
            return 201, self._report_json(row), "/api/v2/reports/" + report_id
        if route == "report_resolve":
            self._fields(body, ("resolution",))
            resolution = body["resolution"].strip() if isinstance(body["resolution"], str) else ""
            if not 1 <= len(resolution) <= 5000:
                raise api.ApiError(400, "Invalid resolution")
            if not rights.moderator(actor, token):
                raise api.ApiError(403, "Moderator access required")
            row = db.execute("SELECT * FROM reports WHERE id=?", (item_id,)).fetchone()
            if row is None:
                raise api.ApiError(404, "Report not found")
            if row["status"] == "resolved":
                raise api.ApiError(409, "Report already resolved")
            db.execute("UPDATE reports SET status='resolved',resolved_by=?,resolved_at=?,resolution=? WHERE id=?",
                       (actor, stamp, resolution, item_id))
            row = db.execute("SELECT * FROM reports WHERE id=?", (item_id,)).fetchone()
            return 200, self._report_json(row), None
        raise api.ApiError(405, "Method not allowed")

    def do_POST(self):
        route, item_id, parsed = self._social_route()
        if route is None:
            return self._v2_error(api.ApiError(404, "Endpoint not found"))
        try:
            self._check_origin()
            self._query(parsed, ())
            actor, token = self._actor()
            key = canonical_uuid(self.headers.get("Idempotency-Key", ""))
            body = self._body()
            digest = hashlib.sha256(json.dumps(body, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
            store = self._records()
            with store.transaction() as db:
                previous = db.execute("SELECT * FROM idempotency WHERE actor_id=? AND key=?",
                                      (actor, key)).fetchone()
                if previous:
                    if previous["method"] != "POST" or previous["path"] != parsed.path or previous["body_sha256"] != digest:
                        raise api.ApiError(409, "Idempotency key reused")
                    status, result, location = previous["status"], json.loads(previous["response"]), None
                    if status == 201:
                        location = {
                            "comments": "/api/v2/comments/",
                            "report_create": "/api/v2/reports/",
                            "profile_post_create": "/api/v2/me/profile-posts/",
                        }.get(route)
                        location = location + result["id"] if location else None
                else:
                    status, result, location = self._social_post(db, route, item_id, actor, token, body)
                    db.execute("INSERT INTO idempotency VALUES (?,?,?,?,?,?,?,?)",
                               (actor, key, "POST", parsed.path, digest,
                                json.dumps(result, separators=(",", ":")), status, now()))
            return self._json(status, result, headers={"Location": location} if location else None)
        except api.ApiError as error:
            self._v2_error(error)
        except sqlite3.IntegrityError:
            self._v2_error(api.ApiError(409, "Record conflict"))

    def _social_put(self, db, route, item_id, actor, token, body):
        rights = self._rights()
        stamp = now()
        if route == "project_vote":
            project = self._published(item_id, token)
            if project["author_id"] == actor:
                raise api.ApiError(403, "Cannot vote on your own project")
            if not rights.legacy_project_vote(item_id, actor, token):
                if not db.execute("SELECT 1 FROM project_votes WHERE project_id=? AND user_id=?",
                                  (item_id, actor)).fetchone():
                    self._check_record_growth(db, actor)
                db.execute("INSERT OR IGNORE INTO project_votes VALUES (?,?,?)", (item_id, actor, stamp))
            count = project["vote_count"] + db.execute(
                "SELECT COUNT(*) n FROM project_votes WHERE project_id=?", (item_id,)).fetchone()["n"]
            return {"count": count, "viewerVoted": True}
        if route == "comment_vote":
            self._fields(body, ("value",))
            value = body["value"]
            if type(value) is not int or value not in (-1, 1):
                raise api.ApiError(400, "Invalid vote")
            comment = self._comment(db, item_id)
            self._published(comment["project_id"], token)
            if comment["author_id"] == actor:
                raise api.ApiError(403, "Cannot vote on your own comment")
            if not db.execute("SELECT 1 FROM comment_votes WHERE comment_id=? AND user_id=?",
                              (item_id, actor)).fetchone():
                self._check_record_growth(db, actor)
            db.execute("INSERT INTO comment_votes VALUES (?,?,?,?) "
                       "ON CONFLICT(comment_id,user_id) DO UPDATE SET value=excluded.value",
                       (item_id, actor, value, stamp))
            row = self._comment(db, item_id)
            result = self._comment_json(db, row, actor)
            return {key: result[key] for key in ("upvotes", "downvotes", "viewerVote")}
        if route == "comment_pin":
            self._fields(body, ("pinned",))
            if type(body["pinned"]) is not bool:
                raise api.ApiError(400, "Invalid pin state")
            comment = self._comment(db, item_id)
            rights.can_delete(comment["project_id"], actor, token)
            db.execute("UPDATE comments SET is_pinned=?,pinned_at=? WHERE id=?",
                       (int(body["pinned"]), stamp if body["pinned"] else None, item_id))
            return self._comment_json(db, self._comment(db, item_id), actor)
        if route == "favorite":
            rights.can_read(item_id, actor, token)
            if not db.execute("SELECT 1 FROM favorites WHERE project_id=? AND user_id=?",
                              (item_id, actor)).fetchone():
                self._check_record_growth(db, actor)
            db.execute("INSERT OR IGNORE INTO favorites VALUES (?,?,?)", (item_id, actor, stamp))
            return {"viewerFavorite": True}
        if route == "subscription":
            rights.profile(item_id, token)
            if item_id == actor:
                raise api.ApiError(403, "Cannot subscribe to yourself")
            legacy = rights.legacy_subscription(item_id, actor, token)
            if not legacy:
                if not db.execute("SELECT 1 FROM subscriptions WHERE profile_id=? AND user_id=?",
                                  (item_id, actor)).fetchone():
                    self._check_record_growth(db, actor)
                db.execute("INSERT OR IGNORE INTO subscriptions VALUES (?,?,?)", (item_id, actor, stamp))
            count = rights.legacy_subscription_count(item_id, token) + db.execute(
                "SELECT COUNT(*) n FROM subscriptions WHERE profile_id=?", (item_id,)).fetchone()["n"]
            return {"subscriberCount": count, "viewerSubscribed": True}
        if route == "profile_content_write":
            self._fields(body, ("bio",))
            text = body["bio"].strip() if isinstance(body["bio"], str) else None
            if text is None or len(text) > 2000:
                raise api.ApiError(400, "Invalid bio")
            if not db.execute("SELECT 1 FROM profile_content WHERE user_id=?", (actor,)).fetchone():
                self._check_record_growth(db, actor)
            db.execute("INSERT INTO profile_content VALUES (?,?) "
                       "ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio", (actor, text))
            return {"bio": text}
        if route == "notification_read":
            row = db.execute("SELECT * FROM notifications WHERE id=? AND recipient_id=?",
                             (item_id, actor)).fetchone()
            if row is None:
                raise api.ApiError(404, "Notification not found")
            read_at = row["read_at"] or stamp
            db.execute("UPDATE notifications SET read_at=? WHERE id=?", (read_at, item_id))
            return {"id": item_id, "readAt": read_at}
        raise api.ApiError(405, "Method not allowed")

    def do_PUT(self):
        route, item_id, parsed = self._social_route()
        if route is None:
            if not parsed.path.startswith("/api/v2/"):
                return super().do_PUT()
            return self._v2_error(api.ApiError(404, "Endpoint not found"))
        try:
            self._check_origin()
            self._query(parsed, ())
            actor, token = self._actor()
            body = self._body() if route in ("comment_vote", "comment_pin", "profile_content_write") else {}
            store = self._records()
            with store.transaction() as db:
                result = self._social_put(db, route, item_id, actor, token, body)
            return self._json(200, result)
        except api.ApiError as error:
            self._v2_error(error)

    def _social_delete(self, db, route, item_id, actor, token):
        rights = self._rights()
        if route == "comment":
            row = self._comment(db, item_id)
            if row["author_id"] != actor and not rights.moderator(actor, token):
                raise api.ApiError(403, "Comment deletion not allowed")
            db.execute("WITH RECURSIVE tree(id) AS (SELECT id FROM comments WHERE id=? "
                       "UNION ALL SELECT c.id FROM comments c JOIN tree t ON c.parent_id=t.id) "
                       "UPDATE comments SET deleted_at=? WHERE id IN (SELECT id FROM tree)",
                       (item_id, now()))
            return None
        if route == "project_vote":
            project = self._published(item_id, token)
            if rights.legacy_project_vote(item_id, actor, token):
                raise api.ApiError(409, "Legacy vote cannot be removed before migration")
            db.execute("DELETE FROM project_votes WHERE project_id=? AND user_id=?", (item_id, actor))
            count = project["vote_count"] + db.execute(
                "SELECT COUNT(*) n FROM project_votes WHERE project_id=?", (item_id,)).fetchone()["n"]
            return {"count": count, "viewerVoted": False}
        if route == "comment_vote":
            row = self._comment(db, item_id)
            db.execute("DELETE FROM comment_votes WHERE comment_id=? AND user_id=?", (item_id, actor))
            result = self._comment_json(db, row, actor)
            return {key: result[key] for key in ("upvotes", "downvotes", "viewerVote")}
        if route == "favorite":
            db.execute("DELETE FROM favorites WHERE project_id=? AND user_id=?", (item_id, actor))
            return {"viewerFavorite": False}
        if route == "subscription":
            if rights.legacy_subscription(item_id, actor, token):
                raise api.ApiError(409, "Legacy subscription cannot be removed before migration")
            db.execute("DELETE FROM subscriptions WHERE profile_id=? AND user_id=?", (item_id, actor))
            count = rights.legacy_subscription_count(item_id, token) + db.execute(
                "SELECT COUNT(*) n FROM subscriptions WHERE profile_id=?", (item_id,)).fetchone()["n"]
            return {"subscriberCount": count, "viewerSubscribed": False}
        if route == "profile_post":
            row = db.execute("SELECT author_id,deleted_at FROM profile_posts WHERE id=?", (item_id,)).fetchone()
            if row is None or row["deleted_at"] is not None:
                raise api.ApiError(404, "Profile post not found")
            if row["author_id"] != actor:
                raise api.ApiError(403, "Profile post deletion not allowed")
            db.execute("UPDATE profile_posts SET deleted_at=? WHERE id=?", (now(), item_id))
            return None
        raise api.ApiError(405, "Method not allowed")

    def do_DELETE(self):
        route, item_id, parsed = self._social_route()
        if route is None:
            if not parsed.path.startswith("/api/v2/"):
                return super().do_DELETE()
            return self._v2_error(api.ApiError(404, "Endpoint not found"))
        try:
            self._check_origin()
            self._query(parsed, ())
            actor, token = self._actor()
            store = self._records()
            with store.transaction() as db:
                result = self._social_delete(db, route, item_id, actor, token)
            if result is None:
                return self._send_bytes(204)
            return self._json(200, result)
        except api.ApiError as error:
            self._v2_error(error)

    def do_PATCH(self):
        route, item_id, parsed = self._social_route()
        if route != "comment":
            return self._v2_error(api.ApiError(404, "Endpoint not found"))
        try:
            self._check_origin()
            self._query(parsed, ())
            actor, token = self._actor()
            body = self._body()
            self._fields(body, ("body",))
            text = body["body"].strip() if isinstance(body["body"], str) else ""
            if not 1 <= len(text) <= 5000:
                raise api.ApiError(400, "Invalid comment")
            store = self._records()
            with store.transaction() as db:
                row = self._comment(db, item_id)
                if row["author_id"] != actor:
                    raise api.ApiError(403, "Comment edit not allowed")
                db.execute("UPDATE comments SET body=?,updated_at=? WHERE id=?", (text, now(), item_id))
                result = self._comment_json(db, self._comment(db, item_id), actor)
            return self._json(200, result)
        except api.ApiError as error:
            self._v2_error(error)

    def do_OPTIONS(self):
        route, _, parsed = self._social_route()
        if route is None:
            return super().do_OPTIONS()
        try:
            self._check_origin()
            if self.headers.get("Access-Control-Request-Method", "") not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
                raise api.ApiError(405, "Method not allowed")
            self.send_response(204)
            self._security_headers()
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Content-Length, Idempotency-Key")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except api.ApiError as error:
            self._v2_error(error)
