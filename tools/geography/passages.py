"""Derive local grade-level walls from existing released outlines and SDOT lines.

Run from the project root with Python 3 and Shapely 2. Source indices are
stable within each layer. Never rewrite the original surveyed rings.
"""

from pathlib import Path
from math import sqrt
import json

from shapely import get_parts, union_all
from shapely.geometry import LineString, Polygon

root = Path(__file__).parents[2] / "data"
# Manually reviewed sections from the city survey. Keep overhead connections
# where a right of way spans a large block. Limit peripheral encroachments
# to their landward footprint, including one dead end in the north.
spans = {
    301: [129],
    4384: [292, 293, 535],
    4387: [294],
    155: [318],
    237: [822, 826, 851],
    5380: [832],
    296: [852],
    2465: [1476],
    513: [1477],
    362: [1730],
    101: [1753],
    2435: [1787],
    5188: [1965],
    144: [1996],
    # Successive tower volumes share the podium at Seventh Ave.
    5749: [1476],
    5959: [1476],
    5960: [1476],
    6075: [1476],
    6076: [1476],
    6077: [1476],
    5794: [1060],
}
corners = {
    2421: [539],
    669: [757],
    4896: [539],
    608: [784],
    3715: [805],
    415: [913],
    668: [1795],
    1185: [1795],
}
north_corners = {
    11348: [2477],
    27566: [4861],
    23891: [5828],
    7391: [2974],
    11338: [3297],
    15020: [4397],
    23889: [5828],
    14867: [6033],
}


def xy(coords):
    lat, lon = coords
    e, s = (lon + 122.3493) * 75171.005, (47.6205 - lat) * 111182.946
    return (sqrt(0.75) * e - 0.5 * s, 0.5 * e + sqrt(0.75) * s)


def load(name):
    return json.loads((root / (name + ".json")).read_text())


def loop(points):
    return [[round(x, 3), round(z, 3)] for x, z in points]


def generate():
    streets = load("streets") + load("north-streets")
    records = []
    for area, rows in [("", spans | corners), ("north-", north_corners)]:
        buildings = load(area + "buildings")
        for index, sections in sorted(rows.items()):
            outline = buildings[index][1]
            parcel = Polygon(list(map(xy, outline))).buffer(0)
            elevated = not area and index in spans
            cuts = []
            samples = []
            for section in sections:
                name, width, points = streets[section]
                road = LineString(list(map(xy, points)))
                width = width or (9 if elevated else 4.6)
                if index == 3715 and not area:
                    width = 3.5  # preserve the outbuilding on the inside of this bend
                cuts.append(
                    road.buffer(
                        width / 2 + (1.62 if elevated else 0.7),
                        cap_style="square",
                        join_style="mitre",
                    )
                )
                assert cuts[-1].intersects(parcel), (section, name, index)
                if not road.intersects(parcel):
                    # The upper sail extends above the right lane only.
                    samples.append(
                        parcel.intersection(road.buffer(width / 2)).representative_point().coords[0]
                    )
                    continue
                for piece in get_parts(road.intersection(parcel)):
                    for n in range(int(piece.length / 3) + 2):
                        samples.append(piece.interpolate(n * 3).coords[0])
            solid = parcel.difference(union_all(cuts))
            pillars = []
            for part in sorted(get_parts(solid), key=lambda p: -p.area):
                if part.area < 1.4:
                    continue
                assert not part.interiors
                pillars.append(loop(list(part.simplify(0.03).exterior.coords)[:-1]))
            assert pillars
            if not elevated:
                if solid.area < 8:
                    print("Small corner", index, solid.area)
                pillars = pillars[:1]
            records.append(
                dict(
                    index=index,
                    north=bool(area),
                    sections=sections,
                    anchor=outline[0],
                    supports=pillars,
                    probes=loop(samples) if elevated else [],
                )
            )
    return records


if __name__ == "__main__":
    result = generate()
    (root / "passages.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
    print(f"{len(result)} grade corrections")
