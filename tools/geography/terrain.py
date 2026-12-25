"""Rebuild the Seattle terrain stack from public National Map exports.

Run with a writable cache outside the repository. Source georeferencing and
hashes are recorded in data/terrain-sources.json. The live service can change.
"""
from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys
import zlib

import numpy as np
import rasterio
import requests
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[2]
# Bounds in the original map's equirectangular coordinates. The engine converts
# these to local ellipsoid meters before rotating 30 degrees to match downtown.
# west, north, east, south, DEM pixels, mesh interval, ortho width, ortho height
REGIONS = {
    'corridor': (-960, -480, 480, 960, 960, 4, 3200, 3200),
    'city': (-2400, -2000, 2800, 3600, 1344, 10, 2720, 2800),
    'north': (-6000, -8000, 3000, 3800, 1580, 10, 2200, 2884),
    'sound': (-20000, -20000, 20000, 20000, 640, 100, 1920, 1920),
    'ranges': (-140000, -140000, 140000, 140000, 1100, 500, 0, 0),
}


def source(name, kind):
    x, y, x2, y2, n, _, w, h = REGIONS[name]
    bounds = [-122.3493+x/75000, 47.6205-y2/111200, -122.3493+x2/75000, 47.6205-y/111200]
    box = ','.join(f'{v:.9f}' for v in bounds)
    if kind == 'dem':
        w = h = n
        host = 'elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation'
        params = 'format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation'
    else:
        host = 'imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery'
        params = 'format=jpg&compressionQuality=92'
    return (f'https://{host}/ImageServer/exportImage?bbox={box}&bboxSR=4326'
            f'&size={w},{h}&imageSR=4326&{params}&adjustAspectRatio=false&f=image')


def build(name, cache):
    x, y, x2, y2, n, step, w, h = REGIONS[name]
    inputs = {}
    for kind in (['dem', 'jpg'] if w else ['dem']):
        url = source(name, kind)
        path = cache / f'{name}.{kind}'
        if not path.exists():
            response = requests.get(url, timeout=150)
            response.raise_for_status()
            if response.content[:2] not in [b'II', b'MM', b'\xff\xd8']:
                raise ValueError(response.content[:400])
            path.write_bytes(response.content)
        inputs[path.name] = dict(url=url, sha256=sha256(path.read_bytes()).hexdigest())
        if kind == 'jpg':
            shutil.copyfile(path, ROOT / 'assets/environment' / path.name)
    cols, rows = (x2-x)//step+1, (y2-y)//step+1
    with rasterio.open(cache / f'{name}.dem') as ds:
        assert ds.crs.to_epsg() == 4326 and ds.width == ds.height == n
        v, u = np.mgrid[0:rows, 0:cols]
        # GeoTIFF pixels are centered half a texel inside the requested bounds.
        samples = map_coordinates(ds.read(1), [v*n/(rows-1)-.5, u*n/(cols-1)-.5],
                                  order=1, mode='nearest')
    unit = 1 if name == 'ranges' else 0.1
    assert np.isfinite(samples).all() and samples.min() > -10 and samples.max() < 4500
    meters = np.rint(samples/unit).astype('<i2')
    # Delta encoding keeps the JS payload small while retaining exact samples.
    delta = np.diff(meters.ravel(), prepend=np.int16(0)).astype('<i2')
    data = b64encode(zlib.compress(delta.tobytes(), 9)).decode()
    return dict(name=name, x=x, z=y, step=step, cols=cols, rows=rows, unit=unit, data=data), inputs


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    (ROOT / 'assets/environment').mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(3) as pool:
        layers, provenance = zip(*pool.map(lambda region: build(region, directory), REGIONS))
    for filename, value in [('terrain', layers), ('terrain-sources', provenance)]:
        (ROOT / f'data/{filename}.json').write_text(json.dumps(value, indent=2)+'\n')
