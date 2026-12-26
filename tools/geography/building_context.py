"""Match construction era, building use, floor count and roof form to rendered outlines.

Run with the environment and archived PBF from facade_tags.py. No address or
occupant fields are retained. Each source row gets three bytes, all zero when
there is no unambiguous match. See data/SOURCES.md for the byte layout.
"""
import argparse
from base64 import b64encode
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re

import osmium
from shapely import STRtree

from facade_tags import DATA, LAYERS, PBF_SHA, match, polygon

CATEGORIES = {
    "house": 1, "detached": 1, "bungalow": 1, "semidetached_house": 1,
    "apartments": 2, "residential": 2, "dormitory": 2, "terrace": 2,
    "retail": 3, "commercial": 3, "supermarket": 3, "kiosk": 3,
    "office": 4, "hotel": 4,
    "industrial": 5, "warehouse": 5, "manufacture": 5,
    "garage": 6, "garages": 6, "parking": 6, "shed": 6,
    "civic": 7, "public": 7, "school": 7, "university": 7, "church": 7,
    "hospital": 7, "library": 7, "fire_station": 7,
}
ROOFS = {"flat": 1, "gabled": 2, "hipped": 3}


def attributes(tags):
    kind = CATEGORIES.get(tags.get("building"), 0)
    shape = ROOFS.get(tags.get("roof:shape"), 0)
    date = tags.get("start_date", "")
    year = int(date[:4]) if re.fullmatch(r"\d{4}(-\d{2}){0,2}", date) else 0
    floors = tags.get("building:levels", "")
    levels = int(floors) if floors.isdecimal() else 0
    return bytes([kind + 8 * shape, year - 1800 if 1800 < year <= 2026 else 0,
                  levels if 0 < levels < 100 else 0])


def extract(path):
    if sha256(path.read_bytes()).hexdigest() != PBF_SHA:
        raise ValueError("Expected the archived Seattle PBF from facade_tags.py")
    keys, shapes, tables = [], [], []
    for layer, name in enumerate([*LAYERS, "sodo-buildings.json"]):
        rows = json.loads((DATA / name).read_bytes())
        tables.append(bytearray(3 * len(rows)))
        for row, (height, ring) in enumerate(rows):
            keys.append((layer, row, height))
            shapes.append(polygon(ring))
    tree = STRtree(shapes)
    areas = (osmium.FileProcessor(path).with_areas()
             .with_filter(osmium.filter.EntityFilter(osmium.osm.AREA))
             .with_filter(osmium.filter.KeyFilter("building", "building:part")))
    hits = {}
    for area in areas:
        info = attributes(area.tags)
        if not any(info):
            continue
        for ring in area.outer_rings():
            p = ring[0]
            if not (47.582 < p.lat < 47.69 and -122.415 < p.lon < -122.31):
                continue
            shape = polygon((node.lat, node.lon) for node in ring)
            key = match(tree, keys, shape, area.tags.get("height", ""))
            if key:
                hits[key] = None if key in hits else info
    counts = Counter()
    for (layer, row), info in hits.items():
        if info:
            tables[layer][row*3:row*3+3] = info
            counts["matched"] += 1
            for field, val in zip(("use","shape","year","floors"),
                                  (info[0] & 7, info[0] >> 3, info[1], info[2])):
                counts[field] += bool(val)
    print(counts)
    return [b64encode(t).decode() for t in tables]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    encoded = extract(parser.parse_args().pbf)
    (DATA / "building-context.json").write_text(json.dumps(encoded, separators=(",", ":")) + "\n")
