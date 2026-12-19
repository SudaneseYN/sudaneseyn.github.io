#!/usr/bin/env python3
"""Refresh the recent-photo block in both SYN media galleries."""

from __future__ import annotations

import json
import os
import re
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
PAGE_FILES = ("media.html", "en/media.html")
START_MARKER = b"<!-- facebook-gallery:start -->"
END_MARKER = b"<!-- facebook-gallery:end -->"
MAX_PHOTOS = 24
MAX_RESPONSE_BYTES = 20 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": (".jpg", lambda data: data.startswith(b"\xff\xd8\xff")),
    "image/png": (".png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    "image/webp": (".webp", lambda data: len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"),
    "image/gif": (".gif", lambda data: data.startswith((b"GIF87a", b"GIF89a"))),
}
MANAGED_IMAGE_RE = re.compile(rb"(?:\.\./)?images/(syn-facebook-\d+\.(?:jpg|png|webp|gif))")


class SyncError(Exception):
    """Raised when an upstream response cannot safely update the gallery."""


def _read_response(request: Request, opener=urlopen, *, limit: int = MAX_RESPONSE_BYTES) -> tuple[bytes, str]:
    try:
        with opener(request, timeout=30) as response:
            data = response.read(limit + 1)
            content_type = response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
    except HTTPError as error:
        detail = error.read(2048).decode("utf-8", errors="replace")
        raise SyncError(f"Upstream request failed with HTTP {error.code}: {detail[:500]}") from None
    except URLError as error:
        raise SyncError(f"Could not reach the upstream service: {error.reason}") from None
    except TimeoutError:
        raise SyncError("The upstream request timed out.") from None

    if len(data) > limit:
        raise SyncError(f"Upstream response exceeded the {limit}-byte safety limit.")
    return data, content_type


def _api_get(url: str, token: str, opener=urlopen) -> dict:
    request = Request(
        url,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "User-Agent": "SudaneseYouthNetworkGallerySync/1.0",
        },
    )
    try:
        body, _ = _read_response(request, opener)
    except SyncError as error:
        raise SyncError(str(error).replace(token, "[REDACTED]")) from None
    try:
        result = json.loads(body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise SyncError("Facebook returned a response that was not valid JSON.") from None
    if not isinstance(result, dict):
        raise SyncError("Facebook returned an unexpected API response.")
    if "error" in result:
        message = result["error"].get("message", "Unknown API error") if isinstance(result["error"], dict) else "Unknown API error"
        raise SyncError(f"Facebook Graph API error: {message}".replace(token, "[REDACTED]"))
    return result


def _parse_created_time(value: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (TypeError, ValueError):
        raise SyncError(f"Facebook returned an invalid photo timestamp: {value!r}") from None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _photo_source(photo: dict) -> str:
    images = photo.get("images")
    if not isinstance(images, list):
        raise SyncError(f"Facebook photo {photo.get('id', '?')} has no image variants.")
    candidates = []
    for image in images:
        if not isinstance(image, dict) or not isinstance(image.get("source"), str):
            continue
        url = image["source"]
        parsed_url = urlparse(url)
        hostname = (parsed_url.hostname or "").lower()
        if parsed_url.scheme != "https" or not (
            hostname.endswith(".fbcdn.net") or hostname.endswith(".fbsbx.com")
        ):
            continue
        try:
            resolution = int(image.get("width", 0) or 0) * int(image.get("height", 0) or 0)
        except (TypeError, ValueError):
            continue
        candidates.append((resolution, url))
    if not candidates:
        raise SyncError(f"Facebook photo {photo.get('id', '?')} has no safe image URL.")
    return max(candidates)[1]


def fetch_recent_photos(token: str, page_id: str, api_version: str, opener=urlopen) -> list[dict]:
    if not re.fullmatch(r"v\d+\.\d+", api_version):
        raise SyncError("FACEBOOK_GRAPH_API_VERSION must look like v27.0.")
    if not re.fullmatch(r"\d+", page_id):
        raise SyncError("FACEBOOK_PAGE_ID must be the numeric Facebook Page ID.")

    query = urlencode({
        "type": "uploaded",
        "fields": "id,images,created_time",
        "limit": 100,
    })
    result = _api_get(f"https://graph.facebook.com/{api_version}/{page_id}/photos?{query}", token, opener)
    photos = result.get("data")
    if not isinstance(photos, list):
        raise SyncError("Facebook did not return a photo list.")

    valid_photos = []
    seen_ids = set()
    for photo in photos:
        if not isinstance(photo, dict) or not re.fullmatch(r"\d+", str(photo.get("id", ""))):
            continue
        if str(photo["id"]) in seen_ids:
            continue
        seen_ids.add(str(photo["id"]))
        try:
            created = _parse_created_time(photo.get("created_time", ""))
            source = _photo_source(photo)
        except SyncError:
            continue
        valid_photos.append({"id": str(photo["id"]), "created": created, "source": source})

    valid_photos.sort(key=lambda photo: photo["created"], reverse=True)
    if not valid_photos:
        raise SyncError("Facebook returned no usable uploaded photos; the existing gallery was left unchanged.")
    return valid_photos[:MAX_PHOTOS]


def _valid_existing_image(path: Path) -> bool:
    try:
        with path.open("rb") as image_file:
            header = image_file.read(12)
            image_file.seek(max(0, path.stat().st_size - 2))
            tail = image_file.read(2)
    except OSError:
        return False
    if header.startswith(b"\xff\xd8\xff"):
        return tail == b"\xff\xd9"
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return tail == b"\x60\x82"
    if header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return True
    return header.startswith((b"GIF87a", b"GIF89a")) and path.suffix == ".gif"


def download_photo(photo: dict, image_dir: Path, opener=urlopen) -> Path:
    stem = f"syn-facebook-{photo['id']}"
    for suffix in (".jpg", ".png", ".webp", ".gif"):
        existing = image_dir / f"{stem}{suffix}"
        if _valid_existing_image(existing):
            return existing

    request = Request(photo["source"], headers={"User-Agent": "SudaneseYouthNetworkGallerySync/1.0"})
    data, content_type = _read_response(request, opener)
    image_type = ALLOWED_IMAGE_TYPES.get(content_type)
    if image_type is None or not image_type[1](data):
        raise SyncError(f"Facebook photo {photo['id']} was not a supported, valid image.")

    image_dir.mkdir(parents=True, exist_ok=True)
    destination = image_dir / f"{stem}{image_type[0]}"
    with tempfile.NamedTemporaryFile(dir=image_dir, delete=False) as temporary:
        temporary.write(data)
        temporary_path = Path(temporary.name)
    os.replace(temporary_path, destination)
    return destination


def _render_figure(filename: str, page_file: str) -> str:
    image_path = f"images/{filename}" if page_file == "media.html" else f"../images/{filename}"
    if page_file == "media.html":
        label = "عرض الصورة بالحجم الكامل"
    else:
        label = "Open full-size image"
    return (
        f'      <figure><button class="media-gallery-open" type="button" aria-label="{label}">'
        f'<img src="{image_path}" alt="" loading="lazy" decoding="async"></button></figure>'
    )


def replace_gallery_block(page: bytes, figures: list[str], newline: bytes) -> tuple[bytes, set[str]]:
    if page.count(START_MARKER) != 1 or page.count(END_MARKER) != 1:
        raise SyncError("Each media page must contain exactly one Facebook gallery marker pair.")
    start = page.index(START_MARKER)
    end = page.index(END_MARKER, start + len(START_MARKER))
    if end < start:
        raise SyncError("Facebook gallery markers are out of order.")
    old_block = page[start + len(START_MARKER):end]
    old_assets = {match.decode("ascii").split("/")[-1] for match in MANAGED_IMAGE_RE.findall(old_block)}
    rendered = newline.join(figure.encode("utf-8") for figure in figures)
    replacement = START_MARKER + newline + rendered + newline + END_MARKER
    return page[:start] + replacement + page[end + len(END_MARKER):], old_assets


def sync_gallery(root: Path, token: str, page_id: str, api_version: str, opener=urlopen) -> bool:
    photos = fetch_recent_photos(token, page_id, api_version, opener)
    image_dir = root / "images"
    downloaded = [(photo, download_photo(photo, image_dir, opener)) for photo in photos]

    page_data = {}
    old_assets: set[str] = set()
    for relative_path in PAGE_FILES:
        path = root / relative_path
        original = path.read_bytes()
        newline = b"\r\n" if b"\r\n" in original else b"\n"
        figures = [
            _render_figure(image_path.name, relative_path)
            for photo, image_path in downloaded
        ]
        updated, previous_assets = replace_gallery_block(original, figures, newline)
        page_data[path] = updated
        old_assets.update(previous_assets)

    changed = False
    active_assets = {path.name for _, path in downloaded}
    for path, content in page_data.items():
        if path.read_bytes() != content:
            path.write_bytes(content)
            changed = True

    for filename in old_assets - active_assets:
        stale_path = image_dir / filename
        if stale_path.is_file():
            stale_path.unlink()
            changed = True

    return changed


def main() -> int:
    token = os.environ.get("FACEBOOK_PAGE_ACCESS_TOKEN", "").strip()
    if not token:
        print("FACEBOOK_PAGE_ACCESS_TOKEN is required to sync the gallery.", file=sys.stderr)
        return 2
    page_id = os.environ.get("FACEBOOK_PAGE_ID", "").strip() or "61552579737453"
    version = os.environ.get("FACEBOOK_GRAPH_API_VERSION", "").strip() or "v27.0"
    try:
        changed = sync_gallery(ROOT, token, page_id, version)
    except SyncError as error:
        print(f"Gallery sync failed: {error}", file=sys.stderr)
        return 1
    print("Recent Facebook photos updated." if changed else "Gallery is already up to date.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
