"""Public, ground-level shopping and dining nodes within the flight area.

Use the same archived snapshot and Python environment as facade_tags.py.
Retain each original point for navigation. Only an unambiguous, nearby
footprint can receive a sign. Exterior bay selection follows the rendered
street and wall geometry at load time.
"""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path

import osmium
from shapely import Point, STRtree

from facade_tags import DATA, LAYERS, PBF_SHA, polygon

# Interior classes in storefronts.ts. Unclassified retail uses general stock.
AMENITIES = {"cafe": 0, "ice_cream": 0, "restaurant": 3, "fast_food": 3,
             "bar": 4, "pub": 4, "bank": 7, "pharmacy": 8}
SHOPS = {"coffee": 0, "books": 1, "florist": 2, "bakery": 3,
         "supermarket": 5, "convenience": 5, "greengrocer": 5,
         "optician": 7, "bicycle": 11, "art": 12}


def extract(path):
    if sha256(path.read_bytes()).hexdigest() != PBF_SHA:
        raise ValueError("Expected the archived Seattle PBF from facade_tags.py")
    keys, shapes = [], []
    for layer, name in enumerate([*LAYERS, "sodo-buildings.json"]):
        for row, (_, ring) in enumerate(json.loads((DATA / name).read_bytes())):
            shapes.append(polygon(ring))
            keys.append((layer, row))
    tree = STRtree(shapes)
    nodes = (osmium.FileProcessor(path)
             .with_filter(osmium.filter.EntityFilter(osmium.osm.NODE))
             .with_filter(osmium.filter.KeyFilter("shop", "amenity")))
    rows = []
    for node in nodes:
        lat, lon = node.location.lat, node.location.lon
        e, s = (lon + 122.3493) * 75171.005, (47.6205 - lat) * 111182.946
        if not (-4450 < e < 2230 and -6680 < s < 3870 and (e < 980 or e - s < 2200)):
            continue
        tags = node.tags
        shop, amenity = tags.get("shop"), tags.get("amenity")
        if amenity not in AMENITIES and shop in (None, "no", "vacant", "closed", "yes", "disused"):
            continue
        if tags.get("level", "0") not in ("0", "G") or tags.get("access") == "private":
            continue
        if any(tags.get(k) == "yes" for k in ("disused", "abandoned", "demolished")):
            continue
        name = " ".join((tags.get("name") or tags.get("brand") or "").split())
        if not (1 < len(name) <= 48) or not any(c.isalpha() for c in name):
            continue
        p = Point(e, s)
        near = sorted((tree.geometries[i].distance(p), i)
                      for i in tree.query(p, predicate="dwithin", distance=1.5))
        layer, row = -1, -1
        if near and (len(near) == 1 or near[1][0] - near[0][0] > .5):
            layer, row = keys[near[0][1]]
        style = AMENITIES.get(amenity, SHOPS.get(shop, 8))
        rows.append([name, lat, lon, layer, row, style, node.id])
    print(len(rows), Counter(r[3] for r in rows))
    return sorted(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    rows = extract(parser.parse_args().pbf)
    (DATA / "storefront-names.json").write_text(json.dumps(
        rows, ensure_ascii=False, separators=(",", ":")) + "\n")
