"""Export northern Seattle from the pinned sources. Run in a separate cache directory."""

import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree
import shapely as sh

import lidar

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import extract
import footprints
import water

ROOT = Path(__file__).resolve().parents[2]
WEST, SOUTH, EAST, NORTH = -122.410, 47.622, -122.335, 47.685
BOX = sh.box(WEST, SOUTH, EAST, NORTH)
REGION = BOX.difference(extract.BOUNDS)
PROJ = lidar.PROJ


def land_mask():
    lakes = [sh.Polygon([(lon, lat) for lat, lon in ring]) for ring in water.water(BOX)]
    land = REGION.difference(sh.union_all(lakes))
    sh.prepare(land)
    return land


def roads(land, region=REGION):
    source = extract.street_source()
    # Thin dense samples in UTM before six-place rounding can turn a
    # smooth curb into a large number of short zigzags in the shader.
    for name, width, points in extract.streets(source, region, tolerance=0.04):
        # The raised Ballard deck owns these three SDOT links. Retain both approaches.
        if name == "BALLARD BR" and max(p[0] for p in points) <= 47.662351:
            continue
        line = sh.LineString([(lon, lat) for lat, lon in points])
        pieces = [points] if land.covers(line) else extract.clipped(line, land)
        for piece in pieces:
            yield [name, width, piece]


def survey(raw):
    # Roof and ground z values come from the same lidar survey and vertical datum.
    earth = raw[raw[:, 3] == 2, :3]
    returns = raw[raw[:, 3] == 1, :3]
    ground = cKDTree(earth[:, :2])
    upper = cKDTree(returns[:, :2])

    def estimate(polygon):
        inset = polygon.buffer(-1.5)
        if inset.is_empty:
            return 0
        west, south, east, north = inset.bounds
        center = ((west + east) * 0.5, (north + south) * 0.5)
        ids = upper.query_ball_point(center, np.hypot(east - west, north - south) * 0.5)
        sample = returns[ids]
        hits = sample[sh.contains_xy(inset, sample[:, 0], sample[:, 1])]
        if len(hits) < 10:
            return 0
        distances, neighbors = ground.query(center, k=12)
        if distances[-1] > 95:
            return 0
        heights = hits[:, 2] - np.median(earth[neighbors, 2])
        valid = heights[(heights > 2.5) & (heights < 170)]
        if len(valid) < max(10, len(hits) * 0.55):
            return 0
        q25, roof, q85 = np.percentile(valid, [25, 68, 85])
        if q85 - q25 > max(5.0, roof * 0.48):
            return 0
        return round(float(roof), 1)

    return estimate


def buildings(land, estimate, region=REGION):
    # Exclude seam duplicates without reindexing any old tower or roof record.
    original = json.loads((ROOT / "data/buildings.json").read_text())
    core = sh.STRtree([sh.Polygon([(lon, lat) for lat, lon in ring]) for _, ring in original])
    known = inferred = unknown = 0
    for height, ring in footprints.buildings(region):
        shape = sh.Polygon([(lon, lat) for lat, lon in ring])
        if not land.contains(shape.centroid):
            continue
        if any(
            shape.intersection(core.geometries[j]).area > 0.5 * shape.area
            for j in core.query(shape)
        ):
            continue
        area = shape.area * 75171 * 111183
        if not height and area < 45:
            continue
        # About 30 cm in Seattle. Keep small turns in surveyed wall lines.
        polygon = sh.transform(shape, PROJ.transform, interleaved=False).simplify(0.45)
        coords = [
            PROJ.transform(x, y, direction="INVERSE") for x, y in polygon.exterior.coords[:-1]
        ]
        points = [[round(lat, 6), round(lon, 6)] for lon, lat in coords]
        if len(points) < 3 or not sh.Polygon(points).is_valid:
            continue
        if height:
            known += 1
        else:
            height = estimate(polygon)
            if height:
                inferred += 1
            else:
                unknown += 1
        yield [height, points]
    print("heights", known, "source,", inferred, "LiDAR,", unknown, "unknown")


def main():
    land = land_mask()
    extract.write("north-streets.json", roads(land))
    bounds = (*PROJ.transform(WEST, SOUTH), *PROJ.transform(EAST, NORTH))
    measure = survey(lidar.points(Path("lidar"), bounds, depth=8))
    extract.write("north-buildings.json", buildings(land, measure))


if __name__ == "__main__":
    main()
