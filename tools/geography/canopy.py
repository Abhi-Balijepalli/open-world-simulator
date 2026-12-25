"""Estimate likely crown centers from the same USGS products as the terrain.

Usage: python tools/geography/canopy.py PATH_TO_TERRAIN_CACHE
The downloaded point cloud, GeoTIFFs and the original ortho exports are inputs.
This is an inference about vegetation, not a street tree inventory.
"""
import json
from pathlib import Path
import sys
import warnings

import numpy as np
import rasterio
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

from lidar import ROOT, PROJ, points
from terrain import REGIONS


def evidence(name, cache, lon, lat, east, south, altitude):
    x, z, x2, z2, *_ = REGIONS[name]
    inside = (east >= x) & (east < x2) & (south >= z) & (south < z2)
    if name == 'city':
        x0, z0, x1, z1, *_ = REGIONS['corridor']
        inside &= ~((east >= x0) & (east < x1) & (south >= z0) & (south < z1))
    with rasterio.open(cache / f'{name}.dem') as ds:
        u, v = (~ds.transform) * (lon[inside], lat[inside])
        ground = map_coordinates(ds.read(1), [v-.5, u-.5], order=1, mode='nearest')
    h = altitude[inside] - ground
    e, s = east[inside], south[inside]

    # Natural-color excess green over a roughly three-meter neighborhood.
    # The bare RGB ortho has no georeferencing tag. Use the export bounds.
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', rasterio.errors.NotGeoreferencedWarning)
        with rasterio.open(ROOT / 'assets/environment' / f'{name}.jpg') as ds:
            rgb = ds.read().astype(np.float32)
            col, row = (e-x)/(x2-x)*ds.width, (s-z)/(z2-z)*ds.height
            sigma = 1.55*ds.width/(x2-x)
            r, g, b = [map_coordinates(gaussian_filter(channel, sigma), [row-.5, col-.5],
                                       order=1, mode='nearest') for channel in rgb]

    score = 2*g-r-b
    keep = ((score > 29) & (g > r+8) & (g > b+3) & (g < 165) &
            (h > 1.1) & (h < 43) & (ground > .5))
    return np.column_stack((e, s, h, score, g))[keep]


def detect(raw, cache):
    # EPT classification 1 contains vegetation mixed with buildings.
    p = raw[raw[:, 3] == 1]
    lon, lat = PROJ.transform(p[:, 0], p[:, 1], direction='INVERSE')
    east, south = (lon+122.3493)*75000, (47.6205-lat)*111200
    candidates = np.concatenate([evidence(name, cache, lon, lat, east, south, p[:, 2])
                                 for name in ('city', 'corridor')])
    return peaks(candidates)


def peaks(candidates):
    centers = candidates[:, :2]
    tree = cKDTree(centers)
    suppressed = np.zeros(len(centers), bool)
    # Encourage peaks in the interior of a crown instead of isolated roof returns.
    height = candidates[:, 2]
    priority = height * np.minimum(candidates[:, 3]/50, 1)
    records = []
    for i in np.argsort(-priority, kind='stable'):
        if suppressed[i]:
            continue
        a = centers[i]
        ids = tree.query_ball_point(a, np.clip(height[i]*.21, 2.9, 5.5))
        sample = candidates[ids]
        valid = sample[sample[:, 2] > height[i]*.57]
        if len(valid) < 3 or valid[:, 3].mean() < 34:
            continue
        e, s, _, _, green = valid.mean(axis=0)
        h = min(39, np.percentile(valid[:, 2], 85))
        if h < 3.5 and not (-960 < e < 480 and -480 < s < 960):
            continue
        # Discard local maxima from the same crown and spurious low returns.
        suppressed[tree.query_ball_point((e, s), np.clip(h*.57, 3.6, 10.8))] = True
        records.append([round(e), round(s), round(h*10), round(green)])
    return sorted(records)


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    records = detect(points(directory / 'lidar'), directory)
    print(len(records), 'estimated centers,',
          sum(-960 <= e < 480 and -480 <= s < 960 for e, s, _, _ in records), 'in corridor')
    target = ROOT / 'assets/vegetation/crowns.json'
    target.write_text(json.dumps(records, separators=(',', ':'))+'\n')
