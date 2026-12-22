"""Discovery must rank across all published projects using V2 votes."""

import json
import io
from pathlib import Path
import threading
import unittest
import urllib.parse
import uuid

from test_v2_storage import V2ServerFixture
import community as api
import v2_discovery
import v2_social
from v2_discovery import V2DiscoveryMixin
from v2_records import RecordStore
from v2_social import V2SocialMixin
from v2_storage import V2StorageMixin


class Handler(V2DiscoveryMixin, V2StorageMixin, V2SocialMixin, api.ApiHandler):
    pass


class Catalog:
    def __init__(self, projects):
        self.projects = projects

    def all_published(self):
        return self.projects


class CatalogFetchTests(unittest.TestCase):
    def test_fetches_every_public_page_without_authentication_secret(self):
        class Opener:
            def __init__(self):
                self.offsets = []

            def open(self, request, timeout):
                self.offsets.append(int(urllib.parse.parse_qs(
                    urllib.parse.urlsplit(request.full_url).query)["offset"][0]))
                self_outer.assertIn("is_published=eq.true", request.full_url)
                self_outer.assertEqual(request.headers["Apikey"], "public-key")
                size = 200 if len(self.offsets) == 1 else 1
                row = {"id": str(uuid.uuid4()), "title": "Program",
                       "created_at": "2026-12-01T00:00:00+00:00", "vote_count": 0,
                       "tags": None, "profiles": {"username": "Author"}}
                return io.BytesIO(json.dumps([row] * size).encode())

        self_outer = self
        opener = Opener()
        catalog = v2_discovery.PublicCatalog("https://example.supabase.co", "public-key", opener)
        self.assertEqual(len(catalog.all_published()), 201)
        self.assertEqual(opener.offsets, [0, 200])


class DiscoveryTests(V2ServerFixture):
    def setUp(self):
        super().setUp()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.old_catalog = v2_discovery.CATALOG
        self.old_records = v2_social.RECORDS
        v2_social.RECORDS = RecordStore(Path(self.temp.name) / "records.sqlite")
        self.ids = [str(uuid.uuid4()) for _ in range(14)]
        v2_discovery.CATALOG = Catalog([
            {"id": item, "title": f"Program {index}",
             "created_at": "2026-12-01T00:00:00+00:00", "vote_count": 0,
             "tags": "drawing", "thumbnail": None,
             "profiles": {"id": self.owner, "username": "Author"}}
            for index, item in enumerate(self.ids)
        ])

    def tearDown(self):
        v2_social.RECORDS.db.close()
        v2_social.RECORDS = self.old_records
        v2_discovery.CATALOG = self.old_catalog
        super().tearDown()

    def test_v2_vote_changes_global_order_before_paging(self):
        target = self.ids[-1]
        with v2_social.RECORDS.transaction() as db:
            db.execute("INSERT INTO project_votes VALUES (?,?,?)",
                       (target, self.other, "2026-12-01T00:00:00+00:00"))
        status, headers, raw = self.request("GET", "/api/v2/discovery/projects?page=1&sort=votes")
        result = json.loads(raw)
        self.assertEqual((status, result["total"]), (200, 14))
        self.assertEqual((result["items"][0]["id"], result["items"][0]["vote_count"]),
                         (target, 1))
        self.assertEqual(len(result["items"]), 12)
        self.assertEqual(headers["Cache-Control"], "no-store")
        status, _, raw = self.request("GET", "/api/v2/discovery/projects?page=2&sort=votes")
        self.assertEqual((status, len(json.loads(raw)["items"])), (200, 2))

    def test_hot_sort_and_filters_use_total_votes(self):
        older, newer = self.ids[:2]
        v2_discovery.CATALOG.projects[0]["title"] = "contest: older"
        v2_discovery.CATALOG.projects[0]["created_at"] = "2026-11-30T00:00:00+00:00"
        v2_discovery.CATALOG.projects[1]["created_at"] = "2026-12-01T00:00:00+00:00"
        with v2_social.RECORDS.transaction() as db:
            for _ in range(3):
                db.execute("INSERT INTO project_votes VALUES (?,?,?)",
                           (older, str(uuid.uuid4()), "2026-12-01T00:00:00+00:00"))
        status, _, raw = self.request("GET", "/api/v2/discovery/projects?sort=hot&category=contests")
        result = json.loads(raw)
        self.assertEqual((status, result["total"], result["items"][0]["id"]), (200, 1, older))
        status, _, raw = self.request("GET", "/api/v2/discovery/projects?searchType=author&term=author")
        self.assertEqual((status, json.loads(raw)["total"]), (200, 14))

    def test_vote_additions_are_batched_and_query_is_validated(self):
        private_id = str(uuid.uuid4())
        with v2_social.RECORDS.transaction() as db:
            db.execute("INSERT INTO project_votes VALUES (?,?,?)",
                       (self.ids[0], self.other, "2026-12-01T00:00:00+00:00"))
            db.execute("INSERT INTO project_votes VALUES (?,?,?)",
                       (private_id, self.other, "2026-12-01T00:00:00+00:00"))
        status, _, raw = self.request("GET", f"/api/v2/projects/vote-additions?ids={self.ids[0]},{self.ids[1]},{private_id}")
        self.assertEqual((status, json.loads(raw)["additions"]), (200, {self.ids[0]: 1}))
        self.assertEqual(self.request("GET", "/api/v2/discovery/projects?sort=wrong")[0], 400)
        self.assertEqual(self.request("GET", "/api/v2/projects/vote-additions?ids=bad")[0], 400)

    def test_main_search_ranges_survive_discovery_move(self):
        older, newer = self.ids[:2]
        v2_discovery.CATALOG.projects[0]["created_at"] = "2026-11-30T12:00:00+00:00"
        with v2_social.RECORDS.transaction() as db:
            db.execute("INSERT INTO project_votes VALUES (?,?,?)",
                       (newer, self.other, "2026-12-01T00:00:00+00:00"))
        path = "/api/v2/discovery/projects?sort=votes&range=votes&rangeStart=1&rangeEnd=1"
        status, _, raw = self.request("GET", path)
        self.assertEqual((status, json.loads(raw)["total"], json.loads(raw)["items"][0]["id"]),
                         (200, 1, newer))
        status, _, raw = self.request(
            "GET", "/api/v2/discovery/projects?range=date&rangeStart=2026-12-01&rangeEnd=2026-12-01")
        self.assertEqual((status, json.loads(raw)["total"]), (200, 13))
        self.assertEqual(self.request("GET", "/api/v2/discovery/projects?range=date&rangeStart=bad")[0], 400)
        self.assertEqual(self.request("GET", "/api/v2/discovery/projects?range=votes&rangeStart=-1")[0], 400)


if __name__ == "__main__":
    unittest.main()
