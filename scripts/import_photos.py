"""Import every published property photograph into the repository.

Reads the photo list for each live property from the booking engine's public
API (the same list the live property websites show, in the same order), then
downloads each image, fixes orientation, and writes two optimized WebP sizes:

    public/photos/<site-slug>/NN.webp      (max 1800 px)
    public/photos/<site-slug>/NN-800.webp  (max 800 px)

and a manifest at data/photos.json with dimensions for each photo.

Signed storage URLs are used only in memory and are never written to disk.
The publishable key below is the public browser key the live sites already
ship; it can only read data that is public anyway.

Run: python scripts/import_photos.py   (needs Pillow)
"""
from __future__ import annotations

import json
import sys
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SUPABASE_URL = "https://c--0629c3a3-b603-4c8f-af7d-22db81f96252-prod.lovable.cloud"
PUBLISHABLE_KEY = "sb_publishable_QVoqSSzp-IWXL3FzRMkm2A_nkIwi8C2"
SIZES = {"": 1800, "-800": 800}


def get(url: str, headers: dict | None = None) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "404stays-photo-import", **(headers or {})})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main() -> int:
    properties = json.loads((ROOT / "data" / "properties.json").read_text())
    manifest: dict[str, list[dict]] = {}
    mf = ROOT / "data" / "photos.json"
    existing = json.loads(mf.read_text()) if mf.exists() else {}
    failed: list[str] = []
    for prop in properties:
        slug, engine_id = prop["slug"], prop["engine"]["propertyId"]
        if prop.get("photos", {}).get("source") == "local":
            # Professional set supplied directly; keep the files already in the repo.
            manifest[slug] = existing.get(slug, [])
            print(f"{slug}: kept {len(manifest[slug])} local photos")
            continue
        api = f"{SUPABASE_URL}/rest/v1/properties?select=photos&status=eq.live&id=eq.{engine_id}"
        try:
            rows = json.loads(get(api, {"apikey": PUBLISHABLE_KEY, "Authorization": f"Bearer {PUBLISHABLE_KEY}"}))
            urls = rows[0]["photos"] if rows else []
        except Exception as exc:  # noqa: BLE001
            print(f"{slug}: could not read photo list ({type(exc).__name__})", file=sys.stderr)
            failed.append(slug)
            continue
        out = ROOT / "public" / "photos" / slug
        out.mkdir(parents=True, exist_ok=True)
        for old in out.glob("*.webp"):
            old.unlink()
        items = []
        for url in urls:
            try:
                im = ImageOps.exif_transpose(Image.open(BytesIO(get(url)))).convert("RGB")
            except Exception:  # noqa: BLE001
                continue
            if min(im.size) < 400:
                continue
            n = f"{len(items) + 1:02d}"
            for suffix, edge in SIZES.items():
                copy = im.copy()
                copy.thumbnail((edge, edge), Image.LANCZOS)
                copy.save(out / f"{n}{suffix}.webp", "WEBP", quality=82, method=6)
            w, h = im.size
            scale = min(1, 1800 / max(w, h))
            items.append({"n": n, "w": round(w * scale), "h": round(h * scale)})
        manifest[slug] = items
        print(f"{slug}: {len(items)} photos")
        if not items:
            failed.append(slug)
    (ROOT / "data" / "photos.json").write_text(json.dumps(manifest, indent=1) + "\n")
    if failed:
        print("Missing photos for: " + ", ".join(failed), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
