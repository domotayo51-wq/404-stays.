"""Import publicly displayed property photographs into local web assets.
Run with Python 3, playwright and Pillow. No signed URLs are persisted."""
from pathlib import Path
from io import BytesIO
from PIL import Image, ImageOps
from playwright.sync_api import sync_playwright
import sys

SITES = {
    "woodlands-retreat": ("https://woodlandsretreatatl.com/", "moores-mill-house"),
    "lithonia-family-home": ("https://lithoniafamilyhome.com/", "lithonia-family-home"),
    "piedmont-park-place": ("https://piedmontparkplace.com/", "modern-midtown-flat-piedmont-park"),
    "midtown-park-suite": ("https://midtownparksuite.com/", "midtown-1br-piedmont-park-free-parking"),
}
out = Path("assets")
out.mkdir(exist_ok=True)
failed = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport={"width":1440,"height":1000})
    for slug,(url,folder) in SITES.items():
        page = context.new_page()
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=60000)
            page.wait_for_function("(folder) => [...document.images].some(i => (i.currentSrc || i.src).includes('/property-photos/'+folder+'/'))", arg=folder, timeout=45000)
            for _ in range(8):
                page.evaluate("window.scrollBy(0,700)")
                page.wait_for_timeout(250)
            urls = page.evaluate("""folder => [...new Set([...document.images].map(i=>i.currentSrc||i.src).filter(s=>s.includes('/property-photos/'+folder+'/')))]""",folder)
            saved = 0
            seen = set()
            for src in urls:
                try:
                    resp = context.request.get(src, timeout=25000)
                    if not resp.ok: continue
                    im = ImageOps.exif_transpose(Image.open(BytesIO(resp.body()))).convert("RGB")
                    if min(im.size)<350: continue
                    key = src.split("?")[0]
                    if key in seen: continue
                    seen.add(key)
                    im.thumbnail((1800,1200))
                    filename = slug+".webp" if saved==0 else f"{slug}-{saved+1}.webp"
                    im.save(out/filename, "WEBP", quality=85, method=6)
                    saved+=1
                    if saved>=4: break
                except Exception:
                    continue
            print(f"{slug}: {saved} images saved")
            if not saved: failed.append(slug)
        except Exception:
            failed.append(slug)
            print(f"{slug}: public gallery unavailable",file=sys.stderr)
        finally:
            page.close()
    browser.close()
if failed:
    print("Missing covers: "+", ".join(failed),file=sys.stderr)
    sys.exit(1)
