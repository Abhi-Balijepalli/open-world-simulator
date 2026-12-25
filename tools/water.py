"""Extract ocean, lake and bay exteriors using the same tile source."""
from footprints import fetch
from extract import WEST, SOUTH, EAST, NORTH, BOUNDS, tile, wgs84, write
import gzip
import mapbox_vector_tile
from shapely import union_all
from shapely.geometry import Polygon
from pmtiles.reader import MmapSource, Reader


def water(bounds=BOUNDS):
    west,south,east,north=bounds.bounds
    left,top=tile(west,north)
    right,bottom=tile(east,south)
    outlines=[]
    with fetch().open("rb") as f:
        reader=Reader(MmapSource(f))
        for x in range(left,right+1):
            for y in range(top,bottom+1):
                raw=reader.get(14,x,y)
                if not raw:
                    continue
                layer=mapbox_vector_tile.decode(
                    gzip.decompress(raw),default_options={"y_coord_down":True}
                ).get("water")
                if not layer:
                    continue
                size=layer["extent"]
                for obj in layer["features"]:
                    if obj["properties"].get("class") not in ("lake","ocean","river"):
                        continue
                    geom=obj["geometry"]
                    coords=geom["coordinates"]
                    if geom["type"]=="Polygon":
                        coords=[coords]
                    for rings in coords:
                        polygon=Polygon([wgs84(x+a/size,y+b/size) for a,b in rings[0]])
                        outlines.append(polygon.buffer(0))
    geom=union_all(outlines).intersection(bounds)
    for poly in getattr(geom,"geoms",[geom]):
        if poly.is_empty or poly.area<1e-6:
            continue
        points=[[round(lat,6),round(lon,6)] for lon,lat in poly.exterior.coords[:-1]]
        yield points


if __name__=="__main__":
    write("water.json",water())
