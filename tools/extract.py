"""Export independent Seattle road and path layers. See SOURCES.md for usage."""
import gzip
import hashlib
import json
import math
from pathlib import Path
import sqlite3
import tempfile
import urllib.request
import zipfile

import mapbox_vector_tile
from pmtiles.reader import MmapSource, Reader
from pyproj import Transformer
from shapely import LineString, box, force_2d, from_wkb
from shapely import transform

WEST, SOUTH, EAST, NORTH = -122.372, 47.593, -122.318, 47.633
BOUNDS = box(WEST, SOUTH, EAST, NORTH)
EXTENT = 2**14


def fetch(file, digest, owner, revision, member):
    path = Path(file)
    if not path.exists():
        url = f"https://codeload.github.com/{owner}/seattle-walkability/zip/{revision}"
        with tempfile.TemporaryFile() as tmp:
            with urllib.request.urlopen(url, timeout=120) as response:
                while chunk := response.read(1024 * 1024):
                    tmp.write(chunk)
            with zipfile.ZipFile(tmp) as archive:
                data = archive.read(f"seattle-walkability-{revision}/{member}")
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"Unexpected source data in {url}")
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected contents in {path}")
    return path


def clipped(line, bounds=BOUNDS):
    clipped_line = line.intersection(bounds)
    for part in getattr(clipped_line, "geoms", [clipped_line]):
        if part.is_empty or part.geom_type != "LineString":
            continue
        points = []
        for lon, lat in part.coords:
            point = [round(lat, 6), round(lon, 6)]
            if not points or points[-1] != point:
                points.append(point)
        if len(points) >= 2:
            yield points


def streets(path, bounds=BOUNDS, tolerance=0):
    wgs = Transformer.from_crs(26910, 4326, always_xy=True)
    # This pinned GeoPackage stores 2D envelopes followed by measured WKB.
    with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as db:
        rows = db.execute(
            "SELECT ONSTREET, SURFACEWIDTH, geom FROM sidewalk_eligible_streets "
            "WHERE ONSTREET IS NOT NULL ORDER BY fid"
        )
        for name, feet, blob in rows:
            if blob[:4] != b'GP\x00\x03':
                raise ValueError("Unexpected GeoPackage header")
            lines = force_2d(from_wkb(blob[40:]))
            for line in lines.geoms:
                if tolerance:
                    line = line.simplify(tolerance)  # NAD83 / UTM zone 10N, metres
                for points in clipped(transform(line, wgs.transform, interleaved=False), bounds):
                    width = round(feet * 0.3048, 1) if feet and feet > 0 else 0
                    yield [name, width, points]


def tile(lon, lat):
    x = int((lon+180)/360*EXTENT)
    y = int((1 - math.asinh(math.tan(math.radians(lat)))/math.pi)*EXTENT/2)
    return x, y


def wgs84(x, y):
    return (x / EXTENT * 360 - 180,
            math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / EXTENT)))))


def paths(path):
    left, top = tile(WEST, NORTH)
    right, bottom = tile(EAST, SOUTH)
    with path.open("rb") as f:
        reader = Reader(MmapSource(f))
        for x in range(left, right+1):
            for y in range(top, bottom+1):
                tile_data = reader.get(14, x, y)
                if not tile_data:
                    continue
                layer = mapbox_vector_tile.decode(
                    gzip.decompress(tile_data), default_options={"y_coord_down": True}
                )["streets"]
                size = layer["extent"]
                bounds = box(*wgs84(x, y+1), *wgs84(x+1, y))
                for feature in layer["features"]:
                    geom = feature["geometry"]
                    lines = geom["coordinates"]
                    if geom["type"] == "LineString":
                        lines = [lines]
                    for points in lines:
                        line = LineString([wgs84(x+a/size, y+b/size) for a,b in points])
                        # Discard buffered edges, which also occur in adjacent tiles.
                        yield from clipped(line.intersection(bounds))


def write(file, iterable):
    data = list(iterable)
    Path(file).write_text(json.dumps(data, separators=(',', ':')) + '\n')
    print(file, len(data), hashlib.sha256(Path(file).read_bytes()).hexdigest())


def street_source():
    return fetch(
        "streets.gpkg", "5fe0b6f2a1fc7028ebd8a623a8ef395457bbd8bd31d8d48a31614a0160827bda",
        "zwake313", "382cb05a31555935b06ee1954ae4a939db84dc25",
        "data/processed/sidewalk_eligible_streets.gpkg")


if __name__ == "__main__":
    write("streets.json", streets(street_source()))
    write("paths.json", paths(fetch(
        "roads.pmtiles", "73587a6cd80e4cb1dc90270293af10e03f456fc5e9f1ddca734143f30cfc75d1",
        "singhh213", "c78e50cb281f7fa407b8a57917383acf9b37b17f",
        "web/public/data/20261204T184015Z/streets.pmtiles")))
