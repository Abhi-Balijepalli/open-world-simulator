"""Report Space Needle leg and crown slices from the King County 2021 EPT.

Run python tools/geography/needle.py CACHE with the same cache as lidar.py.
The city height pass stops at depth seven. Follow the finer hierarchy only
near the tower, keeping the raw tiles in CACHE/lidar for offline repeats.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path

import laspy
import numpy as np
import requests

from lidar import PROJ, SERVICE

OX, OY = PROJ.transform(-122.3493, 47.6205)
DATUM = 41.6


def sample(cache, offline=False):
    cache.mkdir(parents=True, exist_ok=True)

    def fetch(key):
        path = cache / Path(key).name
        if not path.exists():
            if offline:
                raise FileNotFoundError(path)
            response = requests.get(SERVICE + key, timeout=45)
            response.raise_for_status()
            path.write_bytes(response.content)
        return path

    x, y, z, xmax, *_ = json.loads(fetch('ept.json').read_bytes())['bounds']

    def near(key):
        depth, i, j, k = map(int, key.split('-'))
        size = (xmax - x) / 2**depth
        # Select nodes intersecting a 100 x 100 Web Mercator metre box and
        # 35..235 m NAVD88. Do not clip individual heights or classifications.
        return (x + i*size < OX+50 and x + (i+1)*size > OX-50 and
                y + j*size < OY+50 and y + (j+1)*size > OY-50 and
                z + k*size < 235 and z + (k+1)*size > 35)

    def hierarchy(key):
        return json.loads(fetch(f'ept-hierarchy/{key}.json').read_bytes())

    def read(key):
        cloud = laspy.read(fetch(f'ept-data/{key}.laz'), laz_backend=laspy.LazBackend.Lazrs)
        east = (np.asarray(cloud.x) - OX) * .67525
        south = (OY - np.asarray(cloud.y)) * .674
        mask = np.hypot(east, south) < 33
        return np.column_stack((east[mask], south[mask], np.asarray(cloud.z)[mask]-DATUM))

    index = hierarchy('0-0-0-0')
    with ThreadPoolExecutor(4) as pool:
        while pages := [k for k, n in index.items() if n == -1 and near(k)]:
            for page in pool.map(hierarchy, pages):
                index.update(page)
        keys = sorted(k for k, n in index.items() if n > 0 and near(k))
        points = np.concatenate(list(pool.map(read, keys)))
    digest = hashlib.sha256()
    for key in keys:
        digest.update((cache / f'{key}.laz').read_bytes())
    print(len(keys), 'EPT tiles, SHA-256', digest.hexdigest())
    return points


def report(points):
    # Fit the survey axis after clipping around the game origin.
    east, south, height = points.T
    east, south = east-1.27, south+.37
    r = np.hypot(east, south)
    peak = height.max()
    print(f'{len(r)} returns, peak {peak:.2f} m above plaza, {peak+DATUM:.2f} m NAVD88')

    # Fold the three legs onto a common radial axis. The tapered inner
    # threshold suppresses the lift shaft. Some slices also include floors.
    angle = (np.degrees(np.arctan2(south, east))+90) % 120 - 60
    u, v = r*np.cos(np.radians(angle)), r*np.sin(np.radians(angle))
    print('Legs (m)   height   n   radial p2/25/50/75/98   |lateral| p5/25/50/75/95   lateral p50')
    for h in range(12, 121, 4):
        keep = ((height >= h-2) & (height < h+2) & (np.abs(angle) < 30) &
                (u > max(2.2, 14-h*.134)))
        if keep.any():
            print(h, keep.sum(), np.percentile(u[keep], [2, 25, 50, 75, 98]),
                  np.percentile(np.abs(v[keep]), [5, 25, 50, 75, 95]), round(np.median(v[keep]), 2))

    print('Crown (m)   radius   n   height p2/25/50/75/95/100')
    for radius in np.arange(1, 22.25, .5):
        keep = (r >= radius-.25) & (r < radius+.25) & (height > 150) & (height < 165)
        if keep.any():
            print(radius, keep.sum(), np.percentile(height[keep], [2, 25, 50, 75, 95, 100]))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path, help='terrain cache containing the lidar directory')
    parser.add_argument('--offline', action='store_true', help='fail if any EPT inputs are missing')
    args = parser.parse_args()
    with np.printoptions(precision=2):
        report(sample(args.cache / 'lidar', args.offline))
