"""Estimate northern canopies. Run in the north.py cache with a terrain cache path."""

from pathlib import Path
import json
import sys

import numpy as np

from canopy import evidence, peaks
from lidar import ROOT, PROJ, points
from north import WEST, EAST, SOUTH, NORTH


def detect(raw, cache):
    p = raw[raw[:, 3] == 1]
    x0, y0 = PROJ.transform(WEST, SOUTH)
    x1, y1 = PROJ.transform(EAST, NORTH)
    corner_x, corner_y = PROJ.transform(-122.372, 47.633)
    p = p[
        (p[:, 0] >= x0)
        & (p[:, 1] >= y0)
        & (p[:, 0] < x1)
        & (p[:, 1] < y1)
        & ((p[:, 0] < corner_x) | (p[:, 1] > corner_y))
    ]
    lon, lat = PROJ.transform(p[:, 0], p[:, 1], direction="INVERSE")
    east, south = (lon + 122.3493) * 75000, (47.6205 - lat) * 111200
    candidates = evidence("north", cache, lon, lat, east, south, p[:, 2])
    # At the regional imagery resolution, short peaks are often single-story
    # structures. Only retain the higher, better resolved candidates.
    return peaks(candidates[candidates[:, 2] > 5.5])


def thin(records):
    # Budget one dominant crown in each 15 m square. Keep survey locations.
    retained = {}
    for record in sorted(records, key=lambda r: r[2]):
        retained[(record[0] // 15, record[1] // 15)] = record
    return sorted(retained.values())


if __name__ == "__main__":
    bounds = (*PROJ.transform(WEST, SOUTH), *PROJ.transform(EAST, NORTH))
    records = thin(detect(points(Path("lidar"), bounds, depth=8), Path(sys.argv[1])))
    print(len(records), "estimated northern centers")
    target = ROOT / "assets/vegetation/north-crowns.json"
    target.write_text(json.dumps(records, separators=(",", ":")) + "\n")
