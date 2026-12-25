"""Join SDCI's masonry survey points to unambiguous Seattle footprints offline.

Run from the repository root with the exported FeatureCollection as argv[1].
Only the source row numbers are used in game. A structural masonry record
alone is insufficient evidence of the actual cladding color.
"""

import hashlib
import json
from pathlib import Path
import sys

URL = (
    "https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/"
    "SDCI_Unreinforced_Masonry_Buildings/FeatureServer/1/query"
    "?where=1%3D1&outFields=*&outSR=4326&f=geojson"
)


def covers(ring, x, y):
    inside = False
    ay, ax = ring[-1]
    for by, bx in ring:
        if (ay > y) != (by > y) and x < ax + (y - ay) * (bx - ax) / (by - ay):
            inside = not inside
        ay, ax = by, bx
    return inside


def match(features):
    # Bin candidate polygons using their full extent, not their centroid.
    grid = {}
    for layer, file in enumerate(("buildings", "north-buildings")):
        records = json.loads(Path(f"data/{file}.json").read_text())
        for i, (_, ring) in enumerate(records):
            ys, xs = zip(*ring)
            for x in range(int(min(xs) * 1000), int(max(xs) * 1000) + 1):
                for y in range(int(min(ys) * 1000), int(max(ys) * 1000) + 1):
                    grid.setdefault((x, y), []).append((layer, i, ring))
    matches = [set(), set()]
    for point in features:
        x, y = point["geometry"]["coordinates"]
        candidates = grid.get((int(x * 1000), int(y * 1000)), ())
        valid = [(layer, i) for layer, i, ring in candidates if covers(ring, x, y)]
        if len(valid) == 1:
            layer, i = valid[0]
            matches[layer].add(i)
            if "--audit" in sys.argv:
                print(layer, i, point["properties"]["MAF_ADDRESS"])
    return [sorted(rows) for rows in matches]


if __name__ == "__main__":
    data = Path(sys.argv[1]).read_bytes()
    source = json.loads(data)
    if source.get("exceededTransferLimit") or source.get("properties", {}).get(
        "exceededTransferLimit"
    ):
        raise ValueError("Incomplete SDCI response")
    print("Input SHA-256", hashlib.sha256(data).hexdigest())
    central, north = match(source["features"])
    print("Coverage", len(central), len(north))
    Path("data/masonry.json").write_text(
        json.dumps({"central": central, "north": north}, separators=(",", ":")) + "\n"
    )
