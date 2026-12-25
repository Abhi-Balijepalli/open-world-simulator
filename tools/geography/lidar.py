"""Estimate missing heights from USGS King County LiDAR, excluding known OSM heights."""
import concurrent.futures as cf
import hashlib
import json
from pathlib import Path
import sys

import laspy
import numpy as np
import pyproj
import rasterio
import requests
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
import shapely

ROOT = Path(__file__).resolve().parents[2]
SERVICE = 'https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/'
PROJ = pyproj.Transformer.from_crs(4326, 3857, always_xy=True)
X0, Y0 = PROJ.transform(-122.372, 47.593)
X1, Y1 = PROJ.transform(-122.318, 47.633)


def points(cache, bounds=(X0, Y0, X1, Y1), depth=7):
    cache.mkdir(exist_ok=True)
    x0, y0, x1, y1 = bounds

    def fetch(key):
        p = cache / key.rsplit('/', 1)[-1]
        if not p.exists():
            res = requests.get(SERVICE+key, timeout=45)
            res.raise_for_status()
            p.write_bytes(res.content)
        return p

    def intersects(key):
        d, i, j, k = map(int, key.split('-'))
        # EPT bounds are fixed for this specific USGS project.
        s = 109358/2**d
        x, y, z = -13660166+s*i, 5968012+s*j, -55203+s*k
        return x < x1 and x+s > x0 and y < y1 and y+s > y0 and z < 410 and z+s > 0 and d <= depth

    def hierarchy(key):
        return json.loads(fetch('ept-hierarchy/'+key+'.json').read_bytes())

    def download(key):
        path = fetch('ept-data/'+key+'.laz')
        las = laspy.read(path, laz_backend=laspy.LazBackend.Lazrs)
        a = np.array([las.x, las.y, las.z, las.classification]).T
        return a[(a[:, 0] >= x0) & (a[:, 0] <= x1) & (a[:, 1] >= y0) & (a[:, 1] <= y1)]

    index = hierarchy('0-0-0-0')
    with cf.ThreadPoolExecutor(6) as ex:
        keys = [k for k, v in index.items() if v == -1 and intersects(k)]
        for h in ex.map(hierarchy, keys):
            index.update(h)
        keys = sorted(k for k, v in index.items() if v > 0 and intersects(k))
        result = np.concatenate(list(ex.map(download, keys)))
    digest = hashlib.sha256()
    for k in keys:
        digest.update((cache / (k+'.laz')).read_bytes())
    print(len(keys), 'EPT tiles', digest.hexdigest(), len(result), 'points')
    return result


def measure(raw, directory):
    # Unclassified surface returns include roofs and trees. Filter out water,
    # ground, bridge decks and noise, then restrict returns to inset footprints.
    p = raw[raw[:, 3] == 1]
    lon, lat = PROJ.transform(p[:, 0], p[:, 1], direction='INVERSE')
    with rasterio.open(directory / 'city.dem') as ds:
        cols, rows = (~ds.transform) * (lon, lat)
        dem = map_coordinates(ds.read(1), [rows-.5, cols-.5], order=1, mode='nearest')
    heights = p[:, 2]-dem
    tree = cKDTree(p[:, :2])
    known = json.loads((ROOT / 'data/buildings.json').read_text())
    inferred = {}
    for index, (height, ring) in enumerate(known):
        if height:
            continue
        polygon = shapely.Polygon([PROJ.transform(lon, lat) for lat, lon in ring]).buffer(-1.5)
        if polygon.is_empty:
            continue
        west, south, east, north = polygon.bounds
        ids = tree.query_ball_point(((west+east)/2, (north+south)/2), np.hypot(east-west, north-south)/2)
        if len(ids) < 10:
            continue
        subset = p[ids]
        values = heights[ids][shapely.contains_xy(polygon, subset[:, 0], subset[:, 1])]
        valid = values[(values > 2.5) & (values < 310)]
        if len(valid) < max(10, len(values)*.55):
            continue
        # Reject high vertical dispersion, e.g. a small tree in a parking lot.
        q25, roof, q85 = np.percentile(valid, [25, 68, 85])
        if q85-q25 > max(8, roof*.48):
            continue
        inferred[index] = round(float(roof), 1)
    print(len(inferred), 'filled', sum(v > 35 for v in inferred.values()), 'above 35 m')
    (ROOT / 'data/roof-heights.json').write_text(json.dumps(inferred, separators=(',', ':'))+'\n')


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    measure(points(directory / 'lidar'), directory)
