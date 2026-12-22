"""Published project discovery with V2 votes included before sorting."""

from datetime import date, datetime, timedelta, timezone
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid

import community as api
import v2_social


DISCOVERY_PATH = "/api/v2/discovery/projects"
ADDITIONS_PATH = "/api/v2/projects/vote-additions"
PAGE_SIZE = 12
FETCH_SIZE = 200
MAX_PROJECTS = 100_000
SELECT = "id,title,created_at,vote_count,tags,thumbnail:code->>thumbnail,profiles(id,username,project_moderators(role))"
SORTS = frozenset(("hot", "recent", "votes", "oldest", "title"))
SEARCH_TYPES = frozenset(("project", "author", "tag"))
CATEGORIES = frozenset(("all", "regular", "contests"))
RANGES = frozenset(("none", "date", "age", "votes", "length"))
AGES = {"minute": 60, "hour": 3600, "day": 86400, "week": 604800,
        "month": 2592000, "year": 31536000}
CATALOG = None  # Tests may inject a catalog.


class PublicCatalog:
    def __init__(self, base_url=None, publishable_key=None, opener=None):
        self.base_url = (base_url or os.environ.get("SUPABASE_URL", "")).rstrip("/")
        self.key = publishable_key or os.environ.get("SUPABASE_PUBLISHABLE_KEY", "")
        if not self.base_url.startswith("https://") or not self.key:
            raise RuntimeError("Public project catalog is not configured")
        self.lookup_url = (os.environ.get("PUBLICATION_LOOKUP_URL", "").rstrip("/")
                           if base_url is None else "")
        if self.lookup_url and not self.lookup_url.startswith("http://127.0.0.1:"):
            raise RuntimeError("Catalog proxy must use loopback")
        self.opener = opener or urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def all_published(self):
        projects = []
        while True:
            query = urllib.parse.urlencode({
                "select": SELECT, "is_published": "eq.true", "order": "id.asc",
                "limit": str(FETCH_SIZE), "offset": str(len(projects)),
            })
            request = urllib.request.Request(
                f"{self.lookup_url + '/v1/supabase' if self.lookup_url else self.base_url}/rest/v1/projects?{query}",
                headers={"apikey": self.key, "Authorization": "Bearer " + self.key,
                         "Accept": "application/json"},
            )
            try:
                with self.opener.open(request, timeout=8) as response:
                    raw = response.read(2_000_001)
            except (urllib.error.HTTPError, urllib.error.URLError, OSError) as exc:
                raise api.ApiError(503, "Project catalog unavailable") from exc
            if len(raw) > 2_000_000:
                raise api.ApiError(503, "Project catalog page too large")
            try:
                page = json.loads(raw)
                if not isinstance(page, list) or len(page) > FETCH_SIZE:
                    raise ValueError("Invalid project page")
                for row in page:
                    uuid.UUID(row["id"])
                    if type(row["vote_count"]) is not int or row["vote_count"] < 0:
                        raise ValueError("Invalid vote count")
                    if not isinstance(row["title"], str) or not isinstance(row["created_at"], str):
                        raise ValueError("Invalid project")
                    _timestamp(row["created_at"])
                    if row.get("tags") is not None and not isinstance(row["tags"], str):
                        raise ValueError("Invalid project tags")
                    profile = row.get("profiles")
                    if not isinstance(profile, (dict, list, type(None))):
                        raise ValueError("Invalid project profile")
            except (KeyError, TypeError, ValueError) as exc:
                raise api.ApiError(503, "Project catalog unavailable") from exc
            projects.extend(page)
            if len(projects) > MAX_PROJECTS:
                raise api.ApiError(503, "Project catalog exceeds supported size")
            if len(page) < FETCH_SIZE:
                return projects


def vote_additions(project_ids):
    if not project_ids:
        return {}
    store = v2_social.V2SocialMixin._records()
    result = {}
    for start in range(0, len(project_ids), 500):
        batch = project_ids[start:start + 500]
        markers = ",".join("?" for _ in batch)
        rows = store.read(
            f"SELECT project_id,COUNT(*) n FROM project_votes WHERE project_id IN ({markers}) GROUP BY project_id",
            batch,
        )
        result.update({row["project_id"]: row["n"] for row in rows})
    return result


def _timestamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


def discover(projects, additions, page=1, term="", search_type="project",
             category="all", sort="hot", now=None, range_type="none",
             range_start="", range_end=""):
    needle = term.casefold()
    current = now if now is not None else datetime.now(timezone.utc).timestamp()
    date_start = date.fromisoformat(range_start) if range_type == "date" and range_start else None
    date_end = date.fromisoformat(range_end) if range_type == "date" and range_end else None
    age_cutoff = current - AGES.get(range_start or "minute", 60) if range_type == "age" else None
    vote_start = int(range_start) if range_type == "votes" and range_start else None
    vote_end = int(range_end) if range_type == "votes" and range_end else None
    selected = []
    for project in projects:
        title = project["title"]
        contest = title.casefold().startswith("contest:")
        if category == "contests" and not contest or category == "regular" and contest:
            continue
        profile = project.get("profiles") or {}
        if isinstance(profile, list):
            profile = profile[0] if profile else {}
        haystack = {"project": title, "author": profile.get("username") or "",
                    "tag": project.get("tags") or ""}[search_type]
        if needle and needle not in haystack.casefold():
            continue
        item = dict(project)
        item["vote_count"] += additions.get(project["id"], 0)
        created = _timestamp(item["created_at"])
        if date_start and created < datetime.combine(date_start, datetime.min.time(), timezone.utc).timestamp():
            continue
        if date_end and created >= datetime.combine(date_end + timedelta(days=1), datetime.min.time(), timezone.utc).timestamp():
            continue
        if age_cutoff is not None and created < age_cutoff:
            continue
        if vote_start is not None and item["vote_count"] < vote_start:
            continue
        if vote_end is not None and item["vote_count"] > vote_end:
            continue
        selected.append(item)
    selected.sort(key=lambda item: item["id"])
    if sort == "title":
        selected.sort(key=lambda item: item["title"].casefold())
    else:
        selected.sort(key=lambda item: item["created_at"], reverse=sort != "oldest")
        if sort == "votes":
            selected.sort(key=lambda item: item["vote_count"], reverse=True)
        elif sort == "hot":
            selected.sort(key=lambda item: (item["vote_count"] + 1) /
                          (max(0, (current - _timestamp(item["created_at"])) / 3600) + 2) ** 1.5,
                          reverse=True)
    start = (page - 1) * PAGE_SIZE
    return {"items": selected[start:start + PAGE_SIZE], "total": len(selected)}


class V2DiscoveryMixin:
    def _handle_get(self, include_body):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path not in (DISCOVERY_PATH, ADDITIONS_PATH):
            return super()._handle_get(include_body)
        try:
            self._check_origin()
            if not include_body:
                raise api.ApiError(405, "Method not allowed")
            query = urllib.parse.parse_qs(parsed.query, strict_parsing=True)
            if any(len(values) != 1 for values in query.values()):
                raise api.ApiError(400, "Invalid query")
            if parsed.path == ADDITIONS_PATH:
                if set(query) != {"ids"}:
                    raise api.ApiError(400, "Invalid query")
                ids = query["ids"][0].split(",")
                if not 1 <= len(ids) <= 100 or len(ids) != len(set(ids)):
                    raise api.ApiError(400, "Invalid project IDs")
                if any(str(uuid.UUID(item)) != item for item in ids):
                    raise api.ApiError(400, "Invalid project IDs")
                published = {item["id"] for item in (CATALOG or PublicCatalog()).all_published()}
                visible_ids = [item for item in ids if item in published]
                return self._json(200, {"additions": vote_additions(visible_ids)},
                                  headers={"Cache-Control": "no-store"})
            if set(query) - {"page", "term", "searchType", "category", "sort", "range", "rangeStart", "rangeEnd"}:
                raise api.ApiError(400, "Invalid query")
            try:
                page = int(query.get("page", ["1"])[0])
            except ValueError:
                raise api.ApiError(400, "Invalid page") from None
            term = query.get("term", [""])[0].strip()
            search_type = query.get("searchType", ["project"])[0]
            category = query.get("category", ["all"])[0]
            sort = query.get("sort", ["hot"])[0]
            range_type = query.get("range", ["none"])[0]
            range_start = query.get("rangeStart", [""])[0]
            range_end = query.get("rangeEnd", [""])[0]
            if (not 1 <= page <= 10000 or len(term) > 100 or search_type not in SEARCH_TYPES
                    or category not in CATEGORIES or sort not in SORTS or range_type not in RANGES
                    or len(range_start) > 20 or len(range_end) > 20):
                raise api.ApiError(400, "Invalid query")
            if range_type == "age" and (range_start and range_start not in AGES):
                raise api.ApiError(400, "Invalid age range")
            if range_type == "votes":
                if any(value and (not value.isdecimal() or int(value) > 1_000_000)
                       for value in (range_start, range_end)):
                    raise api.ApiError(400, "Invalid vote range")
            projects = (CATALOG or PublicCatalog()).all_published()
            additions = vote_additions([item["id"] for item in projects]) if projects else {}
            return self._json(200, discover(projects, additions, page, term, search_type, category, sort,
                                            range_type=range_type, range_start=range_start, range_end=range_end),
                              headers={"Cache-Control": "no-store"})
        except (ValueError, TypeError):
            self._v2_error(api.ApiError(400, "Invalid query"))
        except api.ApiError as error:
            self._v2_error(error)
