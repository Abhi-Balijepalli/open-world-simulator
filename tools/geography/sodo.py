"""Append the stadium district to the south of the original central layer.

Run from a separate cache with the pinned inputs used by north.py. Keep the
result independent of both older layers so their source indices stay stable.
"""
import json
from pathlib import Path

import shapely as sh

import north


def main():
    west, south, east, seam = -122.36, 47.585, -122.318, north.extract.SOUTH
    region = sh.box(west, south, east, seam)
    # Use the same parity rule as the simulation's shoreline.
    land = sh.Polygon()
    for ring in json.loads((north.ROOT / "data/shoreline.json").read_text()):
        land = land.symmetric_difference(sh.Polygon([(lon, lat) for lat, lon in ring]))
    land = land.intersection(region)
    sh.prepare(land)
    north.extract.write("sodo-streets.json", north.roads(land, region))
    bounds = (*north.PROJ.transform(west, south), *north.PROJ.transform(east, seam))
    estimate = north.survey(north.lidar.points(Path("lidar"), bounds, depth=8))
    north.extract.write("sodo-buildings.json", north.buildings(land, estimate, region))


if __name__ == "__main__":
    main()
