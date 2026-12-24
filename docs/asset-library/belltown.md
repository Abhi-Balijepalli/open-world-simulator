# Belltown and Denny Triangle residences

Emerald City generates four original residential towers in [belltown.ts](../../src/belltown.ts), under the project's Apache-2.0 license. The geographic data retain their own [credits and terms](../../data/SOURCES.md), including © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [OpenMapTiles](https://www.openmaptiles.org/) and USGS King County 2021 LiDAR. The project pages below served as visual references. The game distributes no photographs, textures or meshes from them.

| Project and reference | Runtime heights above grade | Source parts | Triangles | Geometry bytes¹ |
| --- | --- | ---: | ---: | ---: |
| [Spire, VIA / Perkins Eastman](https://perkinseastman.com/projects/spire/) | 25, 122, 126, 133 m | 4 | 12,040 | 759,512 |
| [Insignia North and South, Bosa Development](https://bosadevelopment.com/project/insignia/) | 25, 122, 127, 134 m | 7 | 25,336 | 1,570,704 |
| [McKenzie, Magnusson Klemencic Associates](https://www.mka.com/projects/mckenzie/) | 13, 122, 129, 133 m | 4 | 11,344 | 706,808 |

¹ Estimated GPU buffer cost at 44 bytes per vertex and four bytes per index. There is no additional model download. Each part uses a single level of detail with district frustum culling, shared 768² facade and roof textures, a 512² glass mask and the city's room shader. Individual balconies and rooftop equipment have no separate collision surface. The footprint prisms retain per-part damage. Removing a supporting part can leave a roof suspended.

## How the silhouettes were checked

- Spire's wedge, white framing and dark mechanical screen follow the [architect's project gallery](https://perkinseastman.com/projects/spire/). The 440 ft design height converts to about 134 m. The model keeps the 133 m mapped top.
- Insignia uses a common podium, staggered projecting balconies and pale slab edges based on [Bosa's street-level photograph](https://bosadevelopment.com/project/insignia/). The north tower has almost coincident duplicate shells at source indices 5736, 6114 and 6117. Their runtime heights stay inside the podium to avoid overlapping facades.
- McKenzie's full-site parent at index 5584 originally enclosed the entire [elliptical tower](https://www.mka.com/projects/mckenzie/). The renderer and collision system now treat the broad outline as a 13 m base, following the adjacent mapped low wing. The 22 m wing and three elliptical upper parts remain distinct. The original data files are unchanged.

As a rough scale check, the 99th percentile of the USGS returns within each main shaft footprint reached about 136 m for Spire, 135–136 m for Insignia and 137 m for McKenzie. These figures use the third percentile in a bounding rectangle expanded by ten meters as a ground estimate. Returns can hit equipment or nearby structures. The figures check overall scale and cannot establish each individual setback. Balcony placement, screen patterns, lighting and lobby details are artistic estimates.

Run [the geometry tests](../../tests/belltown.test.mjs) with `node --experimental-strip-types --test tests/belltown.test.mjs`. They check all 15 matched parts, array sizes, index isolation for damage, roof limits and the aggregate triangle budget. The browser review included a view southeast from Denny Way, a low-angle approach to Spire and flyovers of both Insignia roofs and McKenzie.
