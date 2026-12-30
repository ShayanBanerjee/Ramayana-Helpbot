"""Adds photographs of real places from Wikimedia Commons, with their credits.

    python scripts/add_place_photo.py varanasi "File:Ahilya Ghat by the Ganges, Varanasi.jpg"

Pairs of (our name, Commons file title), as many as you like. Saves <name>.jpg (1280px) and
<name>-sm.jpg (560px) in frontend/public/places/, and the photographer, licence and link in
frontend/src/placePhotos.json, which is what the site shows beside every photograph. Only public
domain, CC0, CC BY and CC BY-SA files are accepted. Look at the picture, and check on its page that
it really is the place, before you use it. Needs Pillow.
"""
import html
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from PIL import Image, ImageOps

FRONTEND = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "frontend")
CATALOGUE = os.path.join(FRONTEND, "src", "placePhotos.json")
FOLDER = os.path.join(FRONTEND, "public", "places")
ALLOWED = re.compile(r"^(CC0|Public domain|PD|CC BY(-SA)? \d)", re.I)


def fetch(url: str) -> bytes:
    for attempt in range(6):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "place-photos/1.0"})
            return urllib.request.urlopen(request, timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(int(e.headers.get("Retry-After") or 0) or 10 * (attempt + 1))
    raise SystemExit(f"Still rate-limited: {url}")


def info(title: str) -> dict:
    query = urllib.parse.urlencode({
        "action": "query", "format": "json", "titles": title, "prop": "imageinfo",
        "iiprop": "url|size|extmetadata", "iiurlwidth": 1280,
    })
    page = next(iter(json.loads(fetch(f"https://commons.wikimedia.org/w/api.php?{query}"))["query"]["pages"].values()))
    if "imageinfo" not in page:
        raise SystemExit(f"No such file: {title}")
    return page["imageinfo"][0]


def add(name: str, title: str, catalogue: dict) -> None:
    image = info(title)
    meta = image["extmetadata"]

    def field(key):
        return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", meta.get(key, {}).get("value", ""))).split())

    licence = field("LicenseShortName")
    if not ALLOWED.match(licence):
        raise SystemExit(f"{title}: licence is {licence!r}, which this site may not use")
    picture = ImageOps.exif_transpose(Image.open(io.BytesIO(fetch(image["thumburl"])))).convert("RGB")
    for suffix, side in (("", 1280), ("-sm", 560)):
        copy = picture.copy()
        copy.thumbnail((side, side))
        copy.save(os.path.join(FOLDER, f"{name}{suffix}.jpg"), quality=78, optimize=True, progressive=True)
        if not suffix:
            width, height = copy.size
    artist = re.sub(r"^(User:|Unknown author)", "", field("Artist")).strip() or "Unknown"
    catalogue[name] = {
        "w": width, "h": height, "by": artist[:60], "licence": licence,
        "licenceUrl": field("LicenseUrl").replace("http://", "https://"), "page": image["descriptionurl"],
    }
    print(f"{name}: {title} | {artist[:40]} | {licence}", flush=True)


def main(args):
    if len(args) < 2 or len(args) % 2:
        raise SystemExit(__doc__)
    os.makedirs(FOLDER, exist_ok=True)
    catalogue = json.load(open(CATALOGUE)) if os.path.exists(CATALOGUE) else {}
    for name, title in zip(args[::2], args[1::2]):
        add(name, title, catalogue)
        with open(CATALOGUE, "w") as f:
            json.dump(dict(sorted(catalogue.items())), f, indent=1, ensure_ascii=False)
            f.write("\n")
        time.sleep(2)


if __name__ == "__main__":
    main(sys.argv[1:])
