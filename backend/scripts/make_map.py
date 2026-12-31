"""Paints the Sacred Geography map from Natural Earth's public-domain data.

    python scripts/make_map.py <folder>

The folder needs, from naturalearthdata.com: SR_LR.tif (shaded relief), ne_10m_land.geojson and
ne_10m_rivers_lake_centerlines.geojson. Writes frontend/public/sacred-map.jpg and
frontend/src/mapRivers.json. The map is Web Mercator over the bounds below, which
frontend/src/sacredGeography.js repeats, so places land where their coordinates say. It draws no
political borders. Needs Pillow and numpy.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WEST, EAST, SOUTH, NORTH = 66.5, 92.5, 5.0, 35.5
WIDTH = 2000
RIVERS = {  # Natural Earth's spelling: ours
    "Ganges": "Ganga", "Yamuna": "Yamuna", "Ghäghara": "Sarayu", "Godävari": "Godavari", "Narmada": "Narmada",
    "Krishna": "Krishna", "Tungabhadra": "Tungabhadra", "Cauvery": "Kaveri", "Son": "Son", "Chambal": "Chambal",
    "Mahäna Nadï": "Mahanadi", "Indus": "Sindhu", "Brahmaputra": "Brahmaputra", "Sutlej": "Sutlej", "Betwa": "Betwa",
    "Gandak": "Gandaki", "Tapi": "Tapi", "Bhima": "Bhima",
}


def mercator(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


TOP, BOTTOM = mercator(NORTH), mercator(SOUTH)
HEIGHT = round(WIDTH * (TOP - BOTTOM) / math.radians(EAST - WEST))


def xy(lon, lat, width):
    return (lon - WEST) / (EAST - WEST) * width, (TOP - mercator(lat)) / math.radians(EAST - WEST) * width


def lines(feature):
    g = feature["geometry"]
    if not g:
        return []
    return g["coordinates"] if g["type"].startswith("Multi") else [g["coordinates"]]


def blur(image, radius):
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius * WIDTH / 1500)), float) / 255


def paint(folder):
    Image.MAX_IMAGE_PIXELS = None
    relief = Image.open(os.path.join(folder, "SR_LR.tif")).convert("L")
    d = relief.width / 360
    crop = np.asarray(relief.crop(tuple(int(v * d) for v in (WEST + 180, 90 - NORTH, EAST + 180, 90 - SOUTH))), float)
    lats = np.degrees(2 * np.arctan(np.exp(np.linspace(TOP, BOTTOM, HEIGHT))) - math.pi / 2)
    rows = np.clip((NORTH - lats) / (NORTH - SOUTH) * crop.shape[0], 0, crop.shape[0] - 1).astype(int)
    shade = np.asarray(Image.fromarray(crop[rows].astype("uint8")).resize((WIDTH, HEIGHT), Image.BICUBIC), float) / 255

    big = Image.new("L", (WIDTH * 2, HEIGHT * 2), 0)
    draw = ImageDraw.Draw(big)
    for feature in json.load(open(os.path.join(folder, "ne_10m_land.geojson")))["features"]:
        for polygon in lines(feature):
            ring = polygon[0]
            lons, ys = [p[0] for p in ring], [p[1] for p in ring]
            if max(lons) > WEST - 1 and min(lons) < EAST + 1 and max(ys) > SOUTH - 1 and min(ys) < NORTH + 1:
                draw.polygon([xy(x, max(-80, min(80, y)), WIDTH * 2) for x, y in ring], fill=255)
    mask = big.resize((WIDTH, HEIGHT), Image.LANCZOS)
    on_land = np.asarray(mask, float)[..., None] / 255
    yy, xx = np.mgrid[0:HEIGHT, 0:WIDTH]
    rng = np.random.default_rng(3)

    # Land: ochre drifting to green, lit by the relief.
    drift = Image.fromarray((rng.random((24, 20)) * 255).astype("uint8")).resize((WIDTH, HEIGHT), Image.BICUBIC)
    drift = np.asarray(drift, float)[..., None] / 255 * 0.75
    land = np.array([228, 198, 142.0]) * (1 - drift) + np.array([178, 180, 122.0]) * drift
    level = np.median(shade[np.asarray(mask) > 250])
    k = ((shade - level) * 2.5).clip(-1, 1)[..., None]
    land = np.where(k > 0, land * (1 - k) + np.array([252, 243, 220.0]) * k, land * (1 + k) + np.array([98, 58, 34.0]) * -k)

    # Sea: indigo, with lines that echo the coast, the way miniature painters drew water.
    glow = blur(mask, 46)[..., None] * 0.55
    sea = np.array([34, 57, 90.0]) * (1 - glow) + np.array([92, 132, 150.0]) * glow
    coastwise = mask.point(lambda v: 255 if v > 127 else 0)
    echo = np.zeros((HEIGHT, WIDTH))
    for i, radius in enumerate((9, 19, 31, 45, 61)):
        ridge = np.exp(-(((blur(coastwise, radius) - 0.09) / (0.012 + 0.002 * i)) ** 2))
        echo = np.maximum(echo, ridge * (0.55 - 0.09 * i))
    sea = sea * (1 - echo[..., None]) + np.array([214, 206, 170.0]) * echo[..., None]
    scale = WIDTH / 1500
    sea += (np.sin(yy / 5.2 / scale + np.sin(xx / 23 / scale) * 1.5) * 3)[..., None]

    ink = np.exp(-(((blur(mask, 1.4) - 0.5) / 0.2) ** 2))[..., None] * 0.75
    out = sea * (1 - on_land) + land * on_land
    out = out * (1 - ink) + np.array([66, 34, 16.0]) * ink + rng.normal(0, 2.4, (HEIGHT, WIDTH, 1))
    return soothe(Image.fromarray(out.clip(0, 255).astype("uint8")))


def soothe(image):
    """Rests the eyes: the indigo sea becomes the grey-green of old paper maps, the land a paler sand."""
    rgb = np.asarray(image, float)
    sea = ((rgb[..., 2] - rgb[..., 0] + 8) / 30).clip(0, 1)[..., None]
    light = ((rgb.mean(axis=2) - 55) / 130).clip(0, 1)[..., None]
    water = np.array([150, 183, 180.0]) * (1 - light) + np.array([236, 229, 204.0]) * light
    land = rgb * 0.78 + np.array([250, 238, 214.0]) * 0.22
    return Image.fromarray((water * sea + land * (1 - sea)).clip(0, 255).astype("uint8"))


def rivers(folder):
    found = {}
    for feature in json.load(open(os.path.join(folder, "ne_10m_rivers_lake_centerlines.geojson")))["features"]:
        name = RIVERS.get(feature["properties"].get("name") or "")
        for line in lines(feature) if name else []:
            kept = []
            for point in (xy(p[0], p[1], 1000) for p in line if WEST < p[0] < EAST and SOUTH < p[1] < NORTH):
                if not kept or math.dist(point, kept[-1]) > 2.4:
                    kept.append(point)
            if len(kept) > 2:
                found[name] = found.get(name, "") + "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in kept)
    return found


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    frontend = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "frontend")
    painted = paint(sys.argv[1])
    painted.save(os.path.join(frontend, "public", "sacred-map.jpg"), quality=76, optimize=True, progressive=True)
    painted.resize((700, round(700 * HEIGHT / WIDTH)), Image.LANCZOS).save(
        os.path.join(frontend, "public", "sacred-map-sm.jpg"), quality=74, optimize=True, progressive=True)
    with open(os.path.join(frontend, "src", "mapRivers.json"), "w") as f:
        json.dump(rivers(sys.argv[1]), f, indent=1)
        f.write("\n")
    print(f"{WIDTH}x{HEIGHT}")
