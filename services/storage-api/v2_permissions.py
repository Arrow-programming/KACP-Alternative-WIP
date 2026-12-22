"""Live Supabase project-rights checks for V2; the publishable key is not an admin key."""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid

import community as api


class ProjectPermissions:
    def __init__(self, base_url=None, publishable_key=None, opener=None):
        self.base_url = (base_url or os.environ.get("SUPABASE_URL", "")).rstrip("/")
        self.key = publishable_key or os.environ.get("SUPABASE_PUBLISHABLE_KEY", "")
        if not self.base_url.startswith("https://") or not self.key:
            raise RuntimeError("Supabase permission lookup is not configured")
        self.lookup_url = (os.environ.get("PUBLICATION_LOOKUP_URL", "").rstrip("/")
                           if base_url is None else "")
        if self.lookup_url and not self.lookup_url.startswith("http://127.0.0.1:"):
            raise RuntimeError("Permission proxy must use loopback")
        self.opener = opener or urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def _url(self, path):
        return (self.lookup_url + "/v1/supabase" if self.lookup_url else self.base_url) + path

    def _rows(self, table, params, token):
        url = self._url(f"/rest/v1/{table}?{urllib.parse.urlencode(params)}")
        request = urllib.request.Request(url, headers={
            "apikey": self.key,
            "Authorization": "Bearer " + (token or self.key),
            "Accept": "application/json",
        })
        try:
            with self.opener.open(request, timeout=5) as response:
                raw = response.read(4097)
        except (urllib.error.HTTPError, urllib.error.URLError, OSError) as exc:
            raise api.ApiError(503, "Permission lookup unavailable") from exc
        if len(raw) > 4096:
            raise api.ApiError(503, "Permission lookup unavailable")
        try:
            rows = json.loads(raw)
            if not isinstance(rows, list) or len(rows) > 1:
                raise ValueError("Unexpected permission response")
            return rows
        except (ValueError, TypeError) as exc:
            raise api.ApiError(503, "Permission lookup unavailable") from exc

    def project(self, project_id, token=None):
        project_id = str(uuid.UUID(project_id))
        rows = self._rows("projects", {
            "id": "eq." + project_id,
            "select": "id,author_id,is_published,vote_count",
            "limit": "1",
        }, token)
        if not rows:
            raise api.ApiError(404, "Project not found")
        row = rows[0]
        try:
            if str(uuid.UUID(row["id"])) != project_id:
                raise ValueError("Wrong project")
            row["author_id"] = str(uuid.UUID(row["author_id"]))
            if not isinstance(row["is_published"], bool):
                raise ValueError("Invalid publication flag")
            if type(row["vote_count"]) is not int or row["vote_count"] < 0:
                raise ValueError("Invalid vote count")
        except (KeyError, TypeError, ValueError) as exc:
            raise api.ApiError(503, "Permission lookup unavailable") from exc
        return row

    def contributor(self, project_id, user_id, token):
        rows = self._rows("project_contributors", {
            "project_id": "eq." + project_id,
            "user_id": "eq." + user_id,
            "select": "user_id",
            "limit": "1",
        }, token)
        return bool(rows and rows[0].get("user_id") == user_id)

    def legacy_comment(self, comment_id, token):
        rows = self._rows("project_comments", {
            "id": "eq." + str(uuid.UUID(comment_id)),
            "select": "id,project_id,author_id,category",
            "limit": "1",
        }, token)
        return rows[0] if rows else None

    def legacy_project_vote(self, project_id, user_id, token):
        rows = self._rows("project_votes", {
            "project_id": "eq." + str(uuid.UUID(project_id)),
            "user_id": "eq." + str(uuid.UUID(user_id)),
            "select": "project_id",
            "limit": "1",
        }, token)
        return bool(rows)

    def legacy_subscription(self, profile_id, user_id, token):
        rows = self._rows("profile_subscriptions", {
            "profile_id": "eq." + str(uuid.UUID(profile_id)),
            "subscriber_id": "eq." + str(uuid.UUID(user_id)),
            "select": "profile_id", "limit": "1",
        }, token)
        return bool(rows)

    def legacy_subscription_count(self, profile_id, token):
        request = urllib.request.Request(
            self._url("/rest/v1/rpc/get_profile_subscription"),
            data=json.dumps({"profile_id": str(uuid.UUID(profile_id))}).encode(),
            method="POST", headers={
                "apikey": self.key,
                "Authorization": "Bearer " + (token or self.key),
                "Content-Type": "application/json", "Accept": "application/json",
            })
        try:
            with self.opener.open(request, timeout=5) as response:
                raw = response.read(1025)
            if len(raw) > 1024:
                raise ValueError("Unexpected subscription response")
            result = json.loads(raw)
            count = result["subscriber_count"]
            if type(count) is not int or count < 0:
                raise ValueError("Invalid subscriber count")
            return count
        except (urllib.error.HTTPError, urllib.error.URLError, OSError,
                ValueError, TypeError, KeyError) as exc:
            raise api.ApiError(503, "Subscription lookup unavailable") from exc

    def profile(self, profile_id, token=None):
        profile_id = str(uuid.UUID(profile_id))
        rows = self._rows("profiles", {"id": "eq." + profile_id,
                                        "select": "id", "limit": "1"}, token)
        if not rows:
            raise api.ApiError(404, "Profile not found")
        return rows[0]

    def profile_by_username(self, username, token=None):
        if not username or len(username) > 24 or not username.replace("_", "").isalnum():
            return None
        rows = self._rows("profiles", {"username": "ilike." + username,
                                        "select": "id,username", "limit": "1"}, token)
        if not rows or rows[0].get("username", "").casefold() != username.casefold():
            return None
        try:
            return str(uuid.UUID(rows[0]["id"]))
        except (TypeError, KeyError, ValueError) as exc:
            raise api.ApiError(503, "Permission lookup unavailable") from exc

    def moderator(self, user_id, token):
        request = urllib.request.Request(
            self._url("/rest/v1/rpc/is_project_moderator"),
            data=b"{}", method="POST", headers={
                "apikey": self.key, "Authorization": "Bearer " + token,
                "Content-Type": "application/json", "Accept": "application/json",
            })
        try:
            with self.opener.open(request, timeout=5) as response:
                raw = response.read(32)
            value = json.loads(raw)
        except (urllib.error.HTTPError, urllib.error.URLError, OSError,
                ValueError, TypeError) as exc:
            raise api.ApiError(503, "Permission lookup unavailable") from exc
        if not isinstance(value, bool):
            raise api.ApiError(503, "Permission lookup unavailable")
        return value

    def accept_contributor(self, project_id, user_id, token):
        request = urllib.request.Request(
            self._url("/rest/v1/project_contributors"),
            data=json.dumps({"project_id": project_id, "user_id": user_id}).encode(),
            method="POST", headers={
                "apikey": self.key, "Authorization": "Bearer " + token,
                "Content-Type": "application/json", "Prefer": "resolution=ignore-duplicates",
            })
        try:
            with self.opener.open(request, timeout=5) as response:
                response.read(1)
        except (urllib.error.HTTPError, urllib.error.URLError, OSError) as exc:
            raise api.ApiError(503, "Contributor acceptance unavailable") from exc

    def can_read(self, project_id, user_id=None, token=None):
        row = self.project(project_id, token)
        if row["is_published"] or (user_id and row["author_id"] == user_id):
            return row
        if user_id and token and self.contributor(project_id, user_id, token):
            return row
        raise api.ApiError(404, "Project not found")

    def can_edit(self, project_id, user_id, token):
        row = self.project(project_id, token)
        if row["author_id"] == user_id or self.contributor(project_id, user_id, token):
            return row
        raise api.ApiError(403, "Project edit not allowed")

    def can_delete(self, project_id, user_id, token):
        row = self.project(project_id, token)
        if row["author_id"] == user_id:
            return row
        raise api.ApiError(403, "Project deletion not allowed")
