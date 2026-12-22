"""Community records live in V2 while identity and rights come from Supabase."""

import json
from pathlib import Path
import threading
import uuid

from test_v2_storage import V2ServerFixture
import community as api
import v2_social
from v2_records import RecordStore
from v2_social import V2SocialMixin
from v2_storage import V2StorageMixin


class FakeRights:
    def __init__(self, owner, project_id):
        self.owner = owner
        self.project_id = project_id
        self.published = True
        self.members = set()
        self.legacy_comments = {}
        self.legacy_votes = set()
        self.legacy_subscriptions = set()

    def project(self, project_id, token=None):
        if project_id != self.project_id:
            raise api.ApiError(404, "Project not found")
        return {"id": project_id, "author_id": self.owner, "is_published": self.published,
                "vote_count": len(self.legacy_votes)}

    def legacy_project_vote(self, project_id, user_id, token=None):
        return (project_id, user_id) in self.legacy_votes

    def legacy_subscription(self, profile_id, user_id, token=None):
        return (profile_id, user_id) in self.legacy_subscriptions

    def legacy_subscription_count(self, profile_id, token=None):
        return sum(profile == profile_id for profile, _ in self.legacy_subscriptions)

    def can_read(self, project_id, user_id=None, token=None):
        row = self.project(project_id, token)
        if self.published or user_id == self.owner or user_id in self.members:
            return row
        raise api.ApiError(404, "Project not found")

    def can_delete(self, project_id, user_id, token):
        row = self.project(project_id, token)
        if user_id != self.owner:
            raise api.ApiError(403, "Owner required")
        return row

    def contributor(self, project_id, user_id, token):
        return user_id in self.members

    def profile(self, profile_id, token=None):
        return {"id": profile_id}

    def legacy_comment(self, comment_id, token=None):
        return self.legacy_comments.get(comment_id)

    def profile_by_username(self, username, token=None):
        return self.owner if username.casefold() == "owner" else None

    def moderator(self, user_id, token):
        return user_id == self.owner

    def accept_contributor(self, project_id, user_id, token):
        self.members.add(user_id)


class Handler(V2StorageMixin, V2SocialMixin, api.ApiHandler):
    pass


class V2SocialTests(V2ServerFixture):
    def setUp(self):
        super().setUp()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.project_id = str(uuid.uuid4())
        self.rights = FakeRights(self.owner, self.project_id)
        self.old = (v2_social.RECORDS, v2_social.PERMISSIONS)
        v2_social.RECORDS = RecordStore(Path(self.temp.name) / "community.sqlite")
        v2_social.PERMISSIONS = self.rights

    def tearDown(self):
        v2_social.RECORDS.db.close()
        v2_social.RECORDS, v2_social.PERMISSIONS = self.old
        super().tearDown()

    def json_request(self, method, path, actor=None, data=None, key=None):
        body = json.dumps(data).encode() if data is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        if key:
            headers["Idempotency-Key"] = key
        status, _, raw = self.request(method, path, self.token(actor) if actor else None,
                                      body, headers)
        return status, json.loads(raw) if raw else None

    def test_comments_votes_notifications_and_idempotency(self):
        base = f"/api/v2/projects/{self.project_id}/comments"
        key = str(uuid.uuid4())
        status, comment = self.json_request("POST", base, self.other,
                                            {"body": "Hello", "category": "questions"}, key)
        self.assertEqual(status, 201, comment)
        self.assertEqual(self.json_request("POST", base, self.other,
                                          {"body": "Hello", "category": "questions"}, key),
                         (201, comment))
        status, page = self.json_request("GET", base + "?category=questions")
        self.assertEqual((status, len(page["items"]), page["items"][0]["body"]), (200, 1, "Hello"))
        self.assertEqual(self.json_request("GET", "/api/v2/me/notifications/unread-count", self.owner),
                         (200, {"count": 1}))
        vote = f'/api/v2/comments/{comment["id"]}/vote'
        self.assertEqual(self.json_request("PUT", vote, self.other, {"value": 1})[0], 403)
        self.assertEqual(self.json_request("PUT", vote, self.owner, {"value": 1}),
                         (200, {"upvotes": 1, "downvotes": 0, "viewerVote": 1}))
        self.assertEqual(self.json_request("DELETE", vote, self.owner),
                         (200, {"upvotes": 0, "downvotes": 0, "viewerVote": None}))
        self.assertEqual(self.json_request("PATCH", f'/api/v2/comments/{comment["id"]}',
                                           self.other, {"body": "Edited"})[1]["body"], "Edited")
        pin = f'/api/v2/comments/{comment["id"]}/pin'
        self.assertEqual(self.json_request("PUT", pin, self.other, {"pinned": True})[0], 403)
        self.assertTrue(self.json_request("PUT", pin, self.owner, {"pinned": True})[1]["isPinned"])
        self.assertEqual(self.json_request("DELETE", f'/api/v2/comments/{comment["id"]}', self.other)[0], 204)
        self.assertEqual(self.json_request("GET", base)[1]["items"], [])

    def test_invalid_route_id_returns_http_error(self):
        bad_id = "z" * 36
        status, body = self.json_request("GET", f"/api/v2/projects/{bad_id}/comments")
        self.assertEqual((status, body["error"]["code"]), (404, "not_found"))

    def test_profile_post_replicates_to_subscriber_notifications(self):
        subscription = f"/api/v2/profiles/{self.owner}/subscription"
        self.assertEqual(self.json_request("PUT", subscription, self.other)[0], 200)
        status, post = self.json_request("POST", "/api/v2/me/profile-posts", self.owner,
                                         {"body": "New work"}, str(uuid.uuid4()))
        self.assertEqual(status, 201, post)
        status, page = self.json_request("GET", f"/api/v2/profiles/{self.owner}/posts")
        self.assertEqual((status, page["items"][0]["id"]), (200, post["id"]))
        status, notifications = self.json_request("GET", "/api/v2/me/notifications", self.other)
        self.assertEqual((status, notifications["items"][0]["profilePostId"]), (200, post["id"]))
        self.assertEqual(self.json_request("DELETE", f'/api/v2/me/profile-posts/{post["id"]}',
                                           self.other)[0], 403)
        self.assertEqual(self.json_request("DELETE", f'/api/v2/me/profile-posts/{post["id"]}',
                                           self.owner)[0], 204)
        self.assertEqual(self.json_request("GET", f"/api/v2/profiles/{self.owner}/posts")[1]["items"], [])

    def test_reply_to_visible_legacy_comment_keeps_parent_id(self):
        parent_id = str(uuid.uuid4())
        self.rights.legacy_comments[parent_id] = {
            "id": parent_id, "project_id": self.project_id,
            "author_id": self.owner, "category": "help",
        }
        status, comment = self.json_request(
            "POST", f"/api/v2/projects/{self.project_id}/comments", self.other,
            {"body": "I can help", "category": "help", "parentId": parent_id}, str(uuid.uuid4()))
        self.assertEqual((status, comment["parentId"]), (201, parent_id))
        self.assertEqual(self.json_request("GET", "/api/v2/me/notifications/unread-count", self.owner),
                         (200, {"count": 1}))

    def test_legacy_vote_and_subscription_are_not_duplicated(self):
        self.rights.legacy_votes.add((self.project_id, self.other))
        self.rights.legacy_subscriptions.add((self.owner, self.other))
        vote = f"/api/v2/projects/{self.project_id}/vote"
        sub = f"/api/v2/profiles/{self.owner}/subscription"
        self.assertEqual(self.json_request("GET", vote, self.other),
                         (200, {"count": 1, "viewerVoted": True}))
        self.assertEqual(self.json_request("PUT", vote, self.other),
                         (200, {"count": 1, "viewerVoted": True}))
        self.assertEqual(self.json_request("GET", sub, self.other),
                         (200, {"subscriberCount": 1, "viewerSubscribed": True}))
        self.assertEqual(self.json_request("PUT", sub, self.other),
                         (200, {"subscriberCount": 1, "viewerSubscribed": True}))
        self.assertEqual(v2_social.RECORDS.one("SELECT COUNT(*) n FROM project_votes")["n"], 0)
        self.assertEqual(v2_social.RECORDS.one("SELECT COUNT(*) n FROM subscriptions")["n"], 0)

    def test_relationships_profile_reports_and_invitations(self):
        vote = f"/api/v2/projects/{self.project_id}/vote"
        self.assertEqual(self.json_request("PUT", vote, self.owner)[0], 403)
        self.assertEqual(self.json_request("PUT", vote, self.other),
                         (200, {"count": 1, "viewerVoted": True}))
        self.assertEqual(self.json_request("PUT", vote, self.other)[1]["count"], 1)
        favorite = f"/api/v2/projects/{self.project_id}/favorite"
        self.assertEqual(self.json_request("PUT", favorite, self.other),
                         (200, {"viewerFavorite": True}))
        self.assertEqual(self.json_request("GET", "/api/v2/me/favorites", self.other)[1]["items"][0]["projectId"],
                         self.project_id)
        subscription = f"/api/v2/profiles/{self.owner}/subscription"
        self.assertEqual(self.json_request("PUT", subscription, self.other),
                         (200, {"subscriberCount": 1, "viewerSubscribed": True}))
        self.assertEqual(self.json_request("PUT", "/api/v2/me/profile-content", self.owner,
                                           {"bio": "New bio"}), (200, {"bio": "New bio"}))
        self.assertEqual(self.json_request("GET", f"/api/v2/profiles/{self.owner}/content")[1]["bio"], "New bio")

        invite_key = str(uuid.uuid4())
        status, invite = self.json_request("POST", f"/api/v2/projects/{self.project_id}/invitations",
                                           self.owner, {"recipientId": self.other}, invite_key)
        self.assertEqual(status, 201, invite)
        self.assertEqual(self.json_request("POST", f'/api/v2/me/invitations/{invite["id"]}/respond',
                                           self.other, {"accept": True}, str(uuid.uuid4()))[0], 200)
        self.assertIn(self.other, self.rights.members)

        status, report = self.json_request("POST", "/api/v2/reports", self.other,
                                           {"targetType": "program", "targetId": self.project_id,
                                            "reason": "Off-Topic", "notes": "Review this"}, str(uuid.uuid4()))
        self.assertEqual(status, 201, report)
        self.assertEqual(self.json_request("GET", "/api/v2/mod/reports", self.other)[0], 403)
        self.assertEqual(self.json_request("POST", f'/api/v2/mod/reports/{report["id"]}/resolve',
                                           self.owner, {"resolution": "Reviewed"},
                                           str(uuid.uuid4()))[1]["status"], "resolved")
