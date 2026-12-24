"""Inspect and compare a historical Seattle OpenMapTiles archive offline."""
import argparse
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sqlite3
import tempfile
import zlib

BOUNDS = (-122.372, 47.593, -122.318, 47.633)
CURRENT = Path(__file__).resolve().parents[1] / "data" / "streets.json"
CHUNK = 25_000_000
TILE_LIMIT = 32 * 1024**2


def split(source, directory):
    directory.mkdir(parents=True, exist_ok=False)
    hashes = []
    with source.open("rb") as f:
        while data := f.read(CHUNK):
            (directory / f"{len(hashes):05}.part").write_bytes(data)
            hashes.append(hashlib.sha256(data).hexdigest())
    (directory / "parts.json").write_text(json.dumps(hashes, indent=2))
    print(f"{len(hashes)} parts and parts.json")


def join(directory, output):
    hashes = json.loads((directory / "parts.json").read_text())
    if not isinstance(hashes, list) or not hashes:
        raise ValueError("Empty or invalid manifest")
    with tempfile.TemporaryFile() as assembled:
        for index, expected in enumerate(hashes):
            with (directory / f"{index:05}.part").open("rb") as f:
                data = f.read(CHUNK + 1)
            if len(data) > CHUNK or hashlib.sha256(data).hexdigest() != expected:
                raise ValueError(f"Invalid part {index}")
            assembled.write(data)
        assembled.seek(0)
        with output.open("xb") as f:
            while chunk := assembled.read(CHUNK):
                f.write(chunk)


def tile(lon, lat, n):
    return int((lon + 180) / 360 * n), int(
        (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * n / 2
    )


def unpack(raw):
    if raw.startswith(b"\x1f\x8b"):
        with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:
            raw = f.read(TILE_LIMIT + 1)
    elif raw.startswith((b"x\x9c", b"x\xda", b"x\x01", b"x\x5e")):
        decoder = zlib.decompressobj()
        raw = decoder.decompress(raw, TILE_LIMIT + 1)
        if not decoder.eof:
            raise ValueError("Incomplete or oversized tile")
    if len(raw) > TILE_LIMIT:
        raise ValueError("Oversized tile")
    return raw


def named_lines(db, zoom):
    import mapbox_vector_tile
    from shapely.geometry import LineString, box

    n = 2**zoom
    west, south, east, north = BOUNDS
    left, top = tile(west, north, n)
    right, bottom = tile(east, south, n)
    if (right-left+1) * (bottom-top+1) > 1024:
        raise ValueError("Choose a lower zoom for this comparison")
    query = """SELECT tile_column, tile_row, tile_data FROM tiles
               WHERE zoom_level=? AND tile_column BETWEEN ? AND ?
               AND tile_row BETWEEN ? AND ? ORDER BY tile_column, tile_row"""
    for x, row, raw in db.execute(query, (zoom, left, right, n-1-bottom, n-1-top)):
        y = n - 1 - row  # MBTiles stores TMS rows, vector coordinates start at the top.

        def project(u, v):
            return ((x + u) / n * 360 - 180,
                    math.degrees(math.atan(math.sinh(math.pi * (1 - 2*(y+v)/n)))))

        boundary = box(*BOUNDS).intersection(box(*project(0, 1), *project(1, 0)))
        layers = mapbox_vector_tile.decode(unpack(raw), default_options={"y_coord_down": True})
        for key in ("transportation_name", "transportation"):
            layer = layers.get(key)
            if not layer:
                continue
            extent = layer["extent"]
            for feature in layer["features"]:
                props, geom = feature["properties"], feature["geometry"]
                name = props.get("name") or props.get("name:en") or props.get("name_en")
                if not name or geom["type"] not in ("MultiLineString", "LineString"):
                    continue
                lines = geom["coordinates"]
                for line in ([lines] if geom["type"] == "LineString" else lines):
                    path = LineString([project(a/extent, b/extent) for a, b in line])
                    cropped = path.intersection(boundary)
                    for part in getattr(cropped, "geoms", [cropped]):
                        if part.is_empty or part.geom_type != "LineString":
                            continue
                        coords = [[round(lat, 6), round(lon, 6)] for lon, lat in part.coords]
                        if coords[0] != coords[-1] or len(coords) > 2:
                            yield [name, coords]


def normalize(name):
    abbreviations = dict(zip(
        "STREET AVENUE ROAD BOULEVARD PLACE DRIVE LANE COURT HIGHWAY NORTH SOUTH EAST WEST".split(),
        "ST AVE RD BLVD PL DR LN CT HWY N S E W".split(),
    ))
    return " ".join(abbreviations.get(s, s) for s in re.findall(r"[A-Z0-9]+", name.upper()))


def report(source, output, zoom):
    with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA query_only=ON")
        meta = dict(db.execute("SELECT name, value FROM metadata"))
        levels = [z for z, in db.execute("SELECT DISTINCT zoom_level FROM tiles ORDER BY zoom_level")]
        summary = {k: meta.get(k) for k in ("name", "format", "bounds", "attribution", "version")}
        print(json.dumps({"metadata": summary, "zooms": levels}, indent=2))
        if output is None:
            return
        if zoom is None:
            zoom = max((z for z in levels if z <= 16), default=None)
        if zoom not in levels or not 0 <= zoom <= 22:
            raise ValueError("Select a stored zoom level between 0 and 22")
        streets = list(named_lines(db, zoom))
    if not streets:
        raise ValueError("No named transportation lines in the Seattle bounds at this zoom")
    current = {normalize(name) for name, _, _ in json.loads(CURRENT.read_text())}
    archive = {normalize(name) for name, _ in streets}
    data = {"source": source.name, "metadata": summary, "zoom": zoom, "bounds": BOUNDS,
            "archiveOnly": sorted(archive-current), "currentOnly": sorted(current-archive),
            "sharedNames": sorted(archive & current), "lines": streets}
    with output.open("x") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"{len(streets)} lines, {len(archive & current)} normalized names in common")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest="action")
    for key in ("inspect", "compare", "split", "join"):
        cmd = commands.add_parser(key)
        cmd.add_argument("source", type=Path)
        if key != "inspect":
            cmd.add_argument("output", type=Path)
        if key == "compare":
            cmd.add_argument("--zoom", type=int)
    args = parser.parse_args()
    if args.action == "split":
        split(args.source, args.output)
    elif args.action == "join":
        join(args.source, args.output)
    else:
        report(args.source, getattr(args, "output", None), getattr(args, "zoom", None))


if __name__ == "__main__":
    main()
