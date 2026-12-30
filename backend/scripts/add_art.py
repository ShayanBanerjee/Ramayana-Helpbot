"""Adds a painting to the image library that answers and pages draw from.

Only takes works the Cleveland Museum of Art marks CC0 (free for any use), so nothing of doubtful
copyright or provenance gets in. Find one at https://www.clevelandart.org/art/collection/search
(filter: Open Access); the number is in the API's "id" field:
https://openaccess-api.clevelandart.org/api/artworks/?q=hanuman&cc0=1

    python scripts/add_art.py 314460 --slug ananta --title "Vishnu on the endless serpent" \\
        --alt "Vishnu sleeps on Ananta as Brahma rises on a lotus" --credit "Chamba, c. 1700" \\
        --keys "ananta,shesha,cosmic ocean"

`--batch file.json` adds a list of the same fields. `keys` decide when an answer is offered the
picture, so name what is shown, not themes. Look at the picture before describing it.
Restart the backend afterwards; the frontend picks it up on its next build.
"""
import argparse
import io
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CATALOGUE = os.path.join(ROOT, "frontend", "src", "art.json")
LIBRARY = os.path.join(ROOT, "frontend", "public", "library")
API = "https://openaccess-api.clevelandart.org/api/artworks/"
FULL, SMALL = 1500, 640  # longest side in pixels


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "grantha-art/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def trim(image: Image.Image) -> Image.Image:
    """Cuts away the plain backdrop the museum photographed the page on."""
    backdrop = Image.new("RGB", image.size, image.getpixel((4, 4)))
    difference = ImageChops.difference(image, backdrop).convert("L").point(lambda v: 255 if v > 38 else 0)
    # Shrinking first ignores specks: a row counts only if a fair part of it is painting.
    small = difference.resize((100, 100), Image.BOX).point(lambda v: 255 if v > 90 else 0)
    box = small.getbbox()
    if not box:
        return image
    w, h = image.width / 100, image.height / 100
    return image.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))


def save(image: Image.Image, slug: str) -> tuple:
    os.makedirs(os.path.join(LIBRARY, "small"), exist_ok=True)
    for size, path in ((FULL, f"{slug}.jpg"), (SMALL, f"small/{slug}.jpg")):
        copy = image.copy()
        copy.thumbnail((size, size), Image.LANCZOS)
        copy.save(os.path.join(LIBRARY, path), quality=80, optimize=True, progressive=True)
        if size == FULL:
            dimensions = copy.size
    return dimensions


def add(item: dict) -> dict:
    work = json.loads(fetch(f"{API}{item['id']}"))["data"]
    if work.get("share_license_status") != "CC0":
        raise SystemExit(f"{item['id']} is not CC0; choose another work.")
    image = trim(Image.open(io.BytesIO(fetch(work["images"]["print"]["url"]))).convert("RGB"))
    width, height = save(image, item["slug"])
    return {
        "title": item["title"], "alt": item["alt"], "credit": f"{item['credit']}. Cleveland Museum of Art",
        "source": work["url"], "keys": item["keys"], "w": width, "h": height,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("id", nargs="?")
    parser.add_argument("--batch")
    for name in ("slug", "title", "alt", "credit", "keys"):
        parser.add_argument(f"--{name}")
    args = parser.parse_args()
    if args.batch:
        with open(args.batch) as f:
            items = json.load(f)
    else:
        items = [vars(args)]
        if not all(items[0][k] for k in ("id", "slug", "title", "alt", "credit", "keys")):
            sys.exit("Give an id, --slug, --title, --alt, --credit and --keys, or --batch.")
        items[0]["keys"] = [k.strip().lower() for k in args.keys.split(",") if k.strip()]

    with ThreadPoolExecutor(4) as pool:
        added = dict(zip([i["slug"] for i in items], pool.map(add, items)))
    with open(CATALOGUE) as f:
        catalogue = json.load(f)
    catalogue.update(added)
    with open(CATALOGUE, "w") as f:
        json.dump(catalogue, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Added {', '.join(added)}. The library now holds {len(catalogue)} pictures.")


if __name__ == "__main__":
    main()
