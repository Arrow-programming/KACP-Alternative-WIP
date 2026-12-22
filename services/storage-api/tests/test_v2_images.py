"""Image tickets upload and serve bytes through the V2 API origin."""

import hashlib
import json
import threading
import urllib.parse
import uuid

from test_v2_storage import V2ServerFixture
import community as api
import v2_images
import v2_policy
from v2_images import V2ImageMixin
from v2_records import RecordStore
from v2_storage import V2StorageMixin


class FakeImageStore:
    def __init__(self):
        self.images = {}

    def put(self, key, data, media):
        self.images[key] = (data, media)

    def get(self, key):
        if key not in self.images:
            raise api.ApiError(404, "Image not found")
        data, media = self.images[key]
        return data, media, '"' + hashlib.sha256(data).hexdigest() + '"'

    def usage(self, owner):
        rows = [data for key, (data, _) in self.images.items()
                if key.startswith((f"thumbnails/{owner}/", f"avatars/{owner}/"))]
        return sum(len(data) for data in rows), len(rows)


class Handler(V2ImageMixin, V2StorageMixin, api.ApiHandler):
    pass


class V2ImageTests(V2ServerFixture):
    def setUp(self):
        super().setUp()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
        self.server = api.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.old = (v2_images.IMAGE_STORE, v2_images.TICKET_SECRET,
                    v2_images.PUBLIC_API_ORIGIN, v2_images.TICKET_RECORDS)
        v2_images.IMAGE_STORE = FakeImageStore()
        v2_images.TICKET_SECRET = b"t" * 32
        v2_images.PUBLIC_API_ORIGIN = f"http://127.0.0.1:{self.server.server_port}"
        v2_images.TICKET_RECORDS = RecordStore(self.temp.name + "/tickets.sqlite")

    def tearDown(self):
        v2_images.TICKET_RECORDS.db.close()
        (v2_images.IMAGE_STORE, v2_images.TICKET_SECRET,
         v2_images.PUBLIC_API_ORIGIN, v2_images.TICKET_RECORDS) = self.old
        super().tearDown()

    def test_upload_and_public_read_on_one_api(self):
        image = b"\x89PNG\r\n\x1a\n" + b"small test image"
        request = json.dumps({"kind": "thumbnails", "contentType": "image/png",
                              "size": len(image)}).encode()
        status, _, body = self.request("POST", "/api/v2/images/uploads",
                                       self.token(self.owner), request,
                                       {"Content-Type": "application/json"})
        self.assertEqual(status, 200, body)
        result = json.loads(body)
        upload = urllib.parse.urlsplit(result["uploadUrl"])
        status, _, body = self.request("PUT", upload.path + "?" + upload.query,
                                       body=image, headers={"Content-Type": "image/png"})
        self.assertEqual(status, 200, body)
        public = urllib.parse.urlsplit(result["publicUrl"])
        status, headers, body = self.request("GET", public.path)
        self.assertEqual((status, body, headers["Content-Type"]), (200, image, "image/png"))
        self.assertEqual(self.request("HEAD", public.path)[0], 200)
        self.assertEqual(self.request("PUT", upload.path + "?" + upload.query,
                                      body=image, headers={"Content-Type": "image/png"})[0], 409)
        legacy = "/khan-community/" + result["key"]
        self.assertEqual(self.request("GET", legacy)[2], image)

    def test_bad_media_and_ticket_are_rejected(self):
        bad = json.dumps({"kind": "repositories", "contentType": "text/plain", "size": 3}).encode()
        self.assertEqual(self.request("POST", "/api/v2/images/uploads", self.token(self.owner), bad)[0], 400)
        image_id = str(uuid.uuid4())
        self.assertEqual(self.request("PUT", f"/api/v2/images/uploads/{image_id}?ticket=bad",
                                      body=b"x", headers={"Content-Type": "image/png"})[0], 403)
        self.assertEqual(self.request("GET", "/api/v2/images/thumbnails/../secret.jpg")[0], 404)

    def test_live_image_limit_and_shared_user_quota(self):
        image = b"\x89PNG\r\n\x1a\n" + b"image bytes"
        prior = v2_policy.ACTIVE
        policy = v2_policy.PolicyStore(self.temp.name + "/policy.sqlite")
        v2_policy.ACTIVE = policy
        try:
            policy.set_limit("global", "max_image_bytes", len(image) - 1)
            request = json.dumps({"kind": "avatars", "contentType": "image/png",
                                  "size": len(image)}).encode()
            self.assertEqual(self.request("POST", "/api/v2/images/uploads",
                                          self.token(self.owner), request)[0], 400)
            policy.set_limit("global", "max_image_bytes", 100)
            status, _, body = self.request("POST", "/api/v2/images/uploads",
                                           self.token(self.owner), request)
            self.assertEqual(status, 200)
            upload = urllib.parse.urlsplit(json.loads(body)["uploadUrl"])
            path = upload.path + "?" + upload.query
            policy.set_limit("global", "max_image_bytes", len(image) - 1)
            self.assertEqual(self.request("PUT", path, body=image,
                                          headers={"Content-Type": "image/png"})[0], 413)
            policy.set_limit("global", "max_image_bytes", 100)
            policy.set_limit("global", "quota_bytes", len(image) - 1)
            self.assertEqual(self.request("PUT", path, body=image,
                                          headers={"Content-Type": "image/png"})[0], 413)
            policy.set_limit("global", "quota_bytes", 100)
            self.assertEqual(self.request("PUT", path, body=image,
                                          headers={"Content-Type": "image/png"})[0], 200)
            status, _, body = self.request("GET", "/api/v2/storage/quota",
                                           self.token(self.owner))
            self.assertEqual((status, json.loads(body)["usedBytes"]), (200, len(image)))
        finally:
            v2_policy.ACTIVE = prior
