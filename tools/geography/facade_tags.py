"""Join recorded OSM wall tags to the unfiltered Seattle footprint layers.

Python 3.11 with osmium==4.4.0 and shapely==2.2.0. Keep the BBBike file
outside the repository. The URL rolls forward, so retain a copy for exact
reproduction. Use --refresh only to deliberately process another snapshot.

    curl -fL https://download.bbbike.org/osm/bbbike/Seattle/Seattle.osm.pbf -o /tmp/Seattle.osm.pbf
    python tools/geography/facade_tags.py /tmp/Seattle.osm.pbf

Rows contain layer (0 central, 1 north), original zero-based footprint
index, material, colour, and the OSM way (w) or relation (r) identifier.
Empty tag values mean unknown. See data/SOURCES.md for outline provenance.
"""
import argparse
from collections import defaultdict
from hashlib import sha256
import json
from math import ceil
from pathlib import Path
import re

import osmium
from shapely import Polygon, STRtree

DATA = Path(__file__).resolve().parents[2] / "data"
URL = "https://download.bbbike.org/osm/bbbike/Seattle/Seattle.osm.pbf"
PBF_SHA = "6ec88db630c33af9ff0798e0720fe894a4d3031ee782ea743ee95033cfb81926"
LAYERS = ["buildings.json", "north-buildings.json"]
# Only single CSS names observed in this export. Reject compound/ambiguous
# descriptions instead of selecting one colour from a multi-colour facade.
NAMES = set("""
antiquewhite beige black blanchedalmond blue brown darkseagreen darkslategray ghostwhite
gray grey indianred ivory lightgoldenrodyellow lightgrey lightskyblue lightyellow navy
red rosybrown sienna silver skyblue slategray tan white yellow
""".split())


def polygon(coords):
    # Local metric axes suffice for overlap and centre separation. Compare
    # exteriors only, as the bundled footprints do not retain courtyard holes.
    return Polygon([((lon + 122.3493) * 75171.005, (47.6205 - lat) * 111182.946)
                    for lat, lon in coords])


def walls(area):
    tags = area.tags
    building, part = tags.get("building"), tags.get("building:part")
    if not any(value and value != "no" for value in (building, part)):
        return
    if building in ("ship", "roof", "ruins") or part == "roof":
        return
    material = tags.get("building:material", "").strip().lower()
    colour = tags.get("building:colour", "").strip().lower()
    if not re.fullmatch("[a-z_]+", material):
        material = ""
    if colour not in NAMES and not re.fullmatch("#[a-f0-9]{6}", colour):
        colour = ""
    if material or colour:
        return material, colour


def match(tree, keys, shell, height):
    """Require close shape agreement. Disambiguate stacked parts by height."""
    if not shell.is_valid or not shell.area:
        return
    scores = []
    for i in tree.query(shell):
        other = tree.geometries[i]
        overlap = shell.intersection(other).area
        score = overlap / (shell.area + other.area - overlap)
        if score >= 0.86:
            scores.append((score, i))
    if not scores:
        return
    best = max(scores)[0]
    # Render heights in the original tiles round up to whole metres.
    # Reject mismatches. Never break a tie with a missing height or with
    # heights in the north layer, which include estimates from LiDAR.
    metres = ceil(float(height)) if re.fullmatch(r"\d+(?:\.\d+)?", height) else None
    candidates = [(score, i) for score, i in scores if score >= best - 0.04]
    if metres:
        if len(candidates) > 1 and any(keys[i][0] or not keys[i][2] for _, i in candidates):
            return
        candidates = [(score, i) for score, i in candidates
                      if keys[i][0] or keys[i][2] in (0, metres)]
    if len(candidates) != 1:
        return
    score, i = candidates[0]
    if score >= 0.90 and shell.centroid.distance(tree.geometries[i].centroid) <= 1.5:
        return keys[i][:2]


def extract(path, refresh):
    digest = sha256(path.read_bytes()).hexdigest()
    if digest != PBF_SHA and not refresh:
        raise ValueError("The rolling extract changed. Supply the archived file or use --refresh.")
    features = (osmium.FileProcessor(path).with_areas()
                .with_filter(osmium.filter.EntityFilter(osmium.osm.AREA))
                .with_filter(osmium.filter.KeyFilter("building:material", "building:colour")))
    source = {
        "url": URL,
        "timestamp": features.header.get("osmosis_replication_timestamp"),
        "sha256": digest,
        "credit": "© OpenStreetMap contributors, © OpenMapTiles",
        "licence": "https://opendatacommons.org/licenses/odbl/1-0/",
        "footprints": {},
    }
    keys, shapes = [], []
    for layer, name in enumerate(LAYERS):
        raw = (DATA / name).read_bytes()
        source["footprints"][name] = sha256(raw).hexdigest()
        for index, (h, ring) in enumerate(json.loads(raw)):
            keys.append((layer, index, h))
            shapes.append(polygon(ring))
    tree = STRtree(shapes)
    matched = defaultdict(set)
    for area in features:
        pair = walls(area)
        if pair:
            ref = ("w" if area.from_way() else "r") + str(area.orig_id())
            for ring in area.outer_rings():
                shell = polygon((node.lat, node.lon) for node in ring)
                key = match(tree, keys, shell, area.tags.get("height", ""))
                if key:
                    matched[key].add((*pair, ref))
    # Reject two sources claiming the same outline, even for a shared colour.
    rows = [[*key, *next(iter(values))] for key, values in sorted(matched.items())
            if len(values) == 1]
    if not rows:
        raise ValueError("No matching Seattle walls found")
    return {"source": source, "rows": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    result = extract(args.pbf, args.refresh)
    (DATA / "facade-tags.json").write_text(
        json.dumps(result, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf8"
    )
    rows = result["rows"]
    print(len(rows), "footprints,", sum(bool(row[2]) for row in rows), "materials,",
          sum(bool(row[3]) for row in rows), "colours")
