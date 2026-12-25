"""Rebuild the northern shoreline with the same verified city basemap.

Run this in the cache containing base.pmtiles with tools/extract.py's Python
dependencies. Only the mainland, major islands and large lake holes survive.
"""

import gzip
import json
from pathlib import Path
import sys

import mapbox_vector_tile
from pmtiles.reader import MmapSource, Reader
from shapely import box, union_all
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
from extract import tile, wgs84
from footprints import fetch

WEST, SOUTH, EAST, NORTH = -122.456, 47.585, -122.303, 47.699


def polygons(reader):
    left, top = tile(WEST, NORTH)
    right, bottom = tile(EAST, SOUTH)
    for x in range(left, right + 1):
        for y in range(top, bottom + 1):
            raw = reader.get(14, x, y)
            if not raw:
                raise ValueError(f"Missing source tile {x}, {y}")
            layer = mapbox_vector_tile.decode(
                gzip.decompress(raw), default_options={"y_coord_down": True}
            ).get("water")
            if not layer:
                continue
            extent = layer["extent"]
            for feature in layer["features"]:
                if feature["properties"].get("class") not in ("lake", "ocean", "river"):
                    continue
                geom = feature["geometry"]
                if geom["type"] not in ("Polygon", "MultiPolygon"):
                    continue
                parts = geom["coordinates"]
                for part in parts if geom["type"] == "MultiPolygon" else [parts]:
                    rings = [
                        [wgs84(x + u / extent, y + v / extent) for u, v in ring] for ring in part
                    ]
                    yield Polygon(rings[0], rings[1:]).buffer(0)


def outlines():
    with fetch().open("rb") as f:
        water = union_all(list(polygons(Reader(MmapSource(f)))))
    dry = box(WEST, SOUTH, EAST, NORTH).difference(water)
    for shape in sorted(dry.geoms, key=lambda part: -part.area):
        if shape.area < 1.5e-6:
            continue
        # Pier 58 and the ferry terminal use the counterclockwise west coast.
        land = orient(shape, sign=1)
        for ring in [land.exterior, *land.interiors]:
            if Polygon(ring).area < 1.5e-6:
                continue
            yield [[round(y, 6), round(x, 6)] for x, y in ring.coords[:-1]]


if __name__ == "__main__":
    rings = list(outlines())
    print(len(rings), "rings,", sum(map(len, rings)), "vertices")
    (ROOT / "data" / "shoreline.json").write_text(json.dumps(rings, separators=(",", ":")) + "\n")
