import json
import tempfile
import unittest
from pathlib import Path
from urllib.request import Request

from scripts.sync_facebook_gallery import SyncError, fetch_recent_photos, sync_gallery


JPEG = b"\xff\xd8\xff" + b"test-image" + b"\xff\xd9"


class FakeResponse:
    def __init__(self, body, content_type):
        self.body = body
        self.headers = {"Content-Type": content_type}

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return None

    def read(self, size=-1):
        return self.body if size < 0 else self.body[:size]


class GallerySyncTests(unittest.TestCase):
    def setUp(self):
        self.photos = [
            {
                "id": "200",
                "created_time": "2026-12-18T10:00:00+0000",
                "images": [{"source": "https://scontent.example.fbcdn.net/older.jpg", "width": 100, "height": 100}],
            },
            {
                "id": "300",
                "created_time": "2026-12-19T10:00:00+0000",
                "images": [
                    {"source": "http://scontent.example.fbcdn.net/small.jpg", "width": 500, "height": 500},
                    {"source": "https://scontent.example.fbcdn.net/newest.jpg", "width": 1000, "height": 1000},
                ],
            },
        ]
        self.calls = []

    def opener(self, request: Request, timeout=30):
        self.calls.append(request)
        if "graph.facebook.com" in request.full_url:
            return FakeResponse(json.dumps({"data": self.photos}).encode(), "application/json")
        return FakeResponse(JPEG, "image/jpeg")

    def test_fetch_sorts_newest_first_and_uses_largest_secure_variant(self):
        photos = fetch_recent_photos("test-token", "61552579737453", "v27.0", self.opener)

        self.assertEqual([photo["id"] for photo in photos], ["300", "200"])
        self.assertEqual(photos[0]["source"], "https://scontent.example.fbcdn.net/newest.jpg")
        self.assertEqual(self.calls[0].get_header("Authorization"), "Bearer test-token")
        self.assertNotIn("test-token", self.calls[0].full_url)

    def test_sync_updates_both_languages_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "images").mkdir()
            for page_name, image_prefix in (("media.html", "images/"), ("en/media.html", "../images/")):
                page_path = root / page_name
                page_path.parent.mkdir(parents=True, exist_ok=True)
                page = (
                    f'<div class="media-gallery-grid">\n'
                    f'      <!-- facebook-gallery:start -->\n'
                    f'      <figure><img src="{image_prefix}syn-facebook-100.jpg"></figure>\n'
                    f'      <!-- facebook-gallery:end -->\n'
                    f'      <figure><img src="{image_prefix}archive.jpg"></figure>\n'
                    f"    </div>\n"
                )
                page_path.write_text(page, encoding="utf-8")
            stale_image = root / "images" / "syn-facebook-100.jpg"
            stale_image.write_bytes(JPEG)

            self.assertTrue(sync_gallery(root, "test-token", "61552579737453", "v27.0", self.opener))
            root_page = (root / "media.html").read_text(encoding="utf-8")
            english_page = (root / "en/media.html").read_text(encoding="utf-8")
            self.assertLess(root_page.index("syn-facebook-300.jpg"), root_page.index("syn-facebook-200.jpg"))
            self.assertIn('src="images/syn-facebook-300.jpg"', root_page)
            self.assertIn('src="../images/syn-facebook-300.jpg"', english_page)
            self.assertLess(root_page.index("facebook-gallery:end"), root_page.index("archive.jpg"))
            self.assertFalse(stale_image.exists())
            self.assertTrue((root / "images" / "syn-facebook-300.jpg").is_file())

            self.calls.clear()
            self.assertFalse(sync_gallery(root, "test-token", "61552579737453", "v27.0", self.opener))
            self.assertEqual(len(self.calls), 1)

    def test_invalid_api_version_is_rejected(self):
        with self.assertRaises(SyncError):
            fetch_recent_photos("test-token", "61552579737453", "latest", self.opener)
        with self.assertRaises(SyncError):
            fetch_recent_photos("test-token", "not-a-page-id", "v27.0", self.opener)
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
