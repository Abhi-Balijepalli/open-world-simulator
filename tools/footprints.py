"""Extract building outlines at the same bounds as extract.py."""
import tempfile
import hashlib
import gzip
import zipfile
import urllib.request
from pathlib import Path

import mapbox_vector_tile
from shapely import union_all
from shapely.geometry import shape, Polygon
from pmtiles.reader import MmapSource, Reader
from extract import WEST, SOUTH, EAST, NORTH, BOUNDS, tile, wgs84, write

REVISION="8733f95d715a8c79056c0d5af1d81e2a20120c74"
DIGEST="f98b3e12bd04b4dbe1b138b0a024c1d1451f7c0bbba131c98a2b82a9ef0024ee"


def fetch():
    f=Path("base.pmtiles")
    if not f.exists():
        url=f"https://codeload.github.com/michaelthoreau/pedestrian-sketchiness-map/zip/{REVISION}"
        with tempfile.TemporaryFile() as tmp:
            with urllib.request.urlopen(url,timeout=180) as response:
                while chunk:=response.read(1024*1024):
                    tmp.write(chunk)
            with zipfile.ZipFile(tmp) as archive:
                data=archive.read(f"pedestrian-sketchiness-map-{REVISION}/public/basemap-seattle.pmtiles")
        if hashlib.sha256(data).hexdigest()!=DIGEST:
            raise ValueError("Unexpected map archive contents")
        f.write_bytes(data)
    if hashlib.sha256(f.read_bytes()).hexdigest()!=DIGEST:
        raise ValueError("Unexpected local map data")
    return f


def buildings(bounds=BOUNDS):
    west,south,east,north=bounds.bounds
    left,top=tile(west,north)
    right,bottom=tile(east,south)
    outlines={}
    with fetch().open("rb") as f:
        reader=Reader(MmapSource(f))
        for x in range(left,right+1):
            for y in range(top,bottom+1):
                raw=reader.get(14,x,y)
                if not raw:
                    continue
                layer=mapbox_vector_tile.decode(
                    gzip.decompress(raw),default_options={"y_coord_down":True}
                ).get("building")
                if not layer:
                    continue
                size=layer["extent"]
                for obj in layer["features"]:
                    prop=obj["properties"]
                    h=max(0,prop.get("render_height",0))
                    geom=obj["geometry"]
                    coords=geom["coordinates"]
                    if geom["type"]=="Polygon":
                        coords=[coords]
                    for rings in coords:
                        polygon=shape({"type":"Polygon","coordinates":[
                            [wgs84(x+a/size,y+b/size) for a,b in rings[0]]
                        ]})
                        if not bounds.contains(polygon.centroid):
                            continue
                        outlines.setdefault((obj["id"],h),[]).append(polygon.buffer(0))
    for (_,h),parts in sorted(outlines.items()):
        geom=union_all(parts)
        for poly in getattr(geom,"geoms",[geom]):
            if poly.is_empty or poly.area<1.2e-9:
                continue
            points=[[round(lat,6),round(lon,6)] for lon,lat in poly.exterior.coords[:-1]]
            if len(points)>=3 and Polygon(points).is_valid:
                yield [0 if h==5 else h,points]


if __name__=="__main__":
    write("buildings.json",buildings())
