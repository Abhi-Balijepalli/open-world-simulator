"""Estimate roof tones from the bundled USGS/USDA NAIP exports, offline.

Run python tools/geography/roof_colors.py with Python 3.11, Pillow 11.0.0 and NumPy 1.26.4.
Keys follow the two unfiltered OpenMapTiles/OSM layers in data/SOURCES.md.
An overhead sample estimates roof appearance, never a facade or its material.
"""

from base64 import b64encode
from collections import Counter
from hashlib import sha256
import json
from math import ceil, floor, sqrt
from pathlib import Path
from statistics import median
from urllib.parse import parse_qs, urlsplit

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data'


class Photo:
    def __init__(self, name, record):
        self.name = name
        path = ROOT / 'assets/environment' / name
        if sha256(path.read_bytes()).hexdigest() != record['sha256']:
            raise ValueError(f'Unexpected imagery for {name}')
        # The JPEGs have no embedded transform. The export bounds are the
        # outer edges, so the first pixel centre is (0.5, 0.5).
        params = parse_qs(urlsplit(record['url']).query)
        west, south, east, north = map(float, params['bbox'][0].split(','))
        image = Image.open(path)
        assert image.size == tuple(map(int, params['size'][0].split(',')))
        assert params['imageSR'] == ['4326'] and image.mode == 'RGB'
        self.rgb = image.load()
        self.bounds = west, south, east, north
        self.u = image.width / (east - west)
        self.v = image.height / (north - south)
        self.resolution = max(75000 / self.u, 111200 / self.v)

    def project(self, points):
        west, south, east, north = self.bounds
        if all(south <= lat <= north and west <= lon <= east for lat, lon in points):
            return [((lon - west) * self.u, (north - lat) * self.v) for lat, lon in points]


def interior(points, margin):
    """Sample pixel centres on an inset grid, respecting concave outlines."""
    xs, ys = zip(*points)
    top, bottom = min(ys), max(ys)
    step = max(1, ceil(sqrt((max(xs) - min(xs)) * (bottom - top) / 225)))
    edges = []
    for (x, y), (u, v) in zip(points, points[1:] + points[:1]):
        dx, dy = u - x, v - y
        if dx or dy:
            edges.append((x, y, dx, dy, dx * dx + dy * dy))
    for j in range(ceil(top + margin - 0.5), floor(bottom - margin - 0.5) + 1, step):
        row = j + 0.5
        intersections = sorted(
            x + (row - y) * dx / dy for x, y, dx, dy, _ in edges if (y > row) != (y + dy > row)
        )
        for left, right in zip(intersections[::2], intersections[1::2]):
            for i in range(ceil(left + margin - 0.5), floor(right - margin - 0.5) + 1, step):
                # Horizontal inset alone still admits pixels crossing a
                # slanted edge. Check distance to the actual segments.
                for x, y, dx, dy, length2 in edges:
                    u, v = i + 0.5 - x, row - y
                    t = min(1, max(0, (dx * u + dy * v) / length2))
                    if (u - t * dx) ** 2 + (v - t * dy) ** 2 < margin * margin:
                        break
                else:
                    yield i, j


def usable(r, g, b):
    # Low exposure, blue shadow, excess green in tree canopies, saturated
    # outliers and clipped highlights cannot give a reliable roof tone.
    return (
        r + 2 * g + b >= 288
        and min(r, g, b) >= 38
        and max(r, g, b) < 251
        and not (r < 115 and b > r + 23)
        and not (2 * g - r - b > 28 and g > r + 8 and g > b + 3)
        and max(r, g, b) - min(r, g, b) <= 86
    )


def estimate(photo, points, height):
    # Leave a wider edge setback for tall buildings with relief displacement.
    margin = max(0.5, (1.2 + height * 0.025) / photo.resolution)
    samples = [photo.rgb[p] for p in interior(points, margin)]
    clear = [p for p in samples if usable(*p)]
    if len(clear) < 3 or len(clear) * 2 < len(samples):
        return
    # Suppress roof plant, skylights and residual shadows. At least half
    # the clear pixels must agree with the per-channel medians.
    r, g, b = map(median, zip(*clear))
    patch = [p for p in clear if max(abs(p[0] - r), abs(p[1] - g), abs(p[2] - b)) <= 32]
    if len(patch) < 3 or len(patch) * 2 < len(clear):
        return
    tone = tuple(round(median(channel)) for channel in zip(*patch))
    return tone if usable(*tone) else None


def sample(name, photos):
    records = json.loads((DATA / name).read_text())
    heights = (
        json.loads((DATA / 'roof-heights.json').read_text()) if name == 'buildings.json' else {}
    )
    counts = Counter()
    colors = []
    for i, (height, polygon) in enumerate(records):
        color = None
        for photo in photos:
            ring = photo.project(polygon)
            if ring:
                color = estimate(photo, ring, height or heights.get(str(i), 0))
                if color:
                    counts[photo.name] += 1
                # Do not retry rejected pixels in a blurrier overview.
                break
        colors.append(color)
    print(name, sum(counts.values()), 'of', len(records), dict(counts))
    return colors


def encode(core, north):
    # One shared sRGB palette. Each byte is a 1-based swatch or zero for
    # no reliable reading. Preserve the original row count and order.
    # Farthest-point sampling preserves uncommon copper and clay tones
    # among thousands of near-neutral membranes. Every swatch comes from
    # an actual sample. Break ties by source order using integer distances.
    samples = np.array([p for p in core + north if p], dtype=np.int32)
    nearest = np.full(len(samples), 3 * 256**2, dtype=np.int32)
    codes = np.zeros(len(samples), dtype=np.uint8)
    colors = []
    for code in range(1, 256):
        choice = nearest.argmax()
        if nearest[choice] == 0:
            break
        swatch = samples[choice]
        colors.append(int.from_bytes(swatch.tolist(), 'big'))
        distance = ((samples - swatch) ** 2).sum(axis=1)
        better = distance < nearest
        nearest[better] = distance[better]
        codes[better] = code
    print('Maximum RGB palette distance:', round(sqrt(nearest.max()), 2))
    indices = iter(codes.tobytes())

    def pack(rows):
        return b64encode(bytes(next(indices) if p else 0 for p in rows)).decode('ascii')

    return dict(rgb=colors, core=pack(core), north=pack(north))


if __name__ == '__main__':
    metadata = json.loads((DATA / 'terrain-sources.json').read_text())
    sources = {name: record for layer in metadata for name, record in layer.items()}
    imagery = [
        Photo(name + '.jpg', sources[name + '.jpg']) for name in ('corridor', 'city', 'north')
    ]
    result = encode(sample('buildings.json', imagery), sample('north-buildings.json', imagery))
    (DATA / 'roof-colors.json').write_text(json.dumps(result, separators=(',', ':')) + '\n')
