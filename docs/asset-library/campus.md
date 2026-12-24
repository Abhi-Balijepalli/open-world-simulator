# Seattle Center architecture

The Emerald City team wrote these exterior models as procedural Three.js geometry. The Apache-2.0 source files are in [src/campus.ts](../../src/campus.ts) and its sibling modules. They generate the meshes when the city loads and require no separate model downloads. The models share a single detail level. Meshes are batched per site and finish for frustum culling. Static physical meshes carry the `campusSolid` flag. The moving train, lettering, spray and beacon are visual effects.

## Measurements and rights

The [site table](../../src/campus-sites.ts) uses east and south offsets from 47.6205° N, 122.3493° W, before the 30° game rotation. Its rectangles exclude overlapping generic buildings. They are wider than some facades to handle multipart buildings. Placement uses the [campus map](https://www.seattlecenter.com/Documents/CampusMap/SC_map_color_05-05-2025.pdf), building outlines, USDA NAIP aerial imagery and the USGS King County point cloud. See [geographic sources and reproduction](../../data/SOURCES.md) for survey dates, licensing and coordinate transformations. Preserve attribution to © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [OpenMapTiles](https://www.openmaptiles.org/), City of Seattle, USGS and USDA. The underlying OpenStreetMap-derived data remain under ODbL 1.0.

The architectural links below supplied dimensions and visual references. No third-party photograph, map artwork, trademark graphic, sculpture or mural texture is bundled by these modules. The mural stage uses an original arrangement of colored panels. Signage uses facility names in plain type.

| Site | Triangles | Geometry bytes | Main details |
| --- | ---: | ---: | --- |
| Space Needle | 34,648 | 1,748,796 | Six curved beam assemblies, lifts, louvers, viewing decks, beacon, uplighting |
| Climate Pledge Arena | 11,814 | 647,012 | Ruled roof quadrants, tripods, curtain wall, lobby |
| Museum of Pop Culture | 21,110 | 659,036 | Six lofted metal surfaces, varied cladding, track passage |
| Guideway and train | 13,488 | 949,248 | Twin beams, 68 piers, four animated cars |
| Monorail station | 626 | 48,812 | Elevated platform, canopy and signage |
| Pacific Science Center | 21,378 | 1,211,456 | Five arches, pools, ribbed halls and dome |
| Armory | 4,096 | 319,456 | Stepped roof and flanking towers |
| Chihuly glasshouse | 1,628 | 106,104 | Gabled roof and framing |
| Chihuly galleries | 158 | 12,308 | Low galleries and entrance canopy |
| Children's Theatre | 2,186 | 150,332 | Cylindrical foyer and fly tower |
| Fisher Pavilion | 638 | 49,748 | Terrace and recessed glazing |
| Mural Amphitheatre | 312 | 24,336 | Stage and panel backdrop |
| International Fountain | 17,976 | 489,924 | Terrain-fitted apron, steel dome and 32 jets |

Counts sum each mesh's indexed triangles and its vertex and index buffers, including the text quads. They exclude engine overhead, textures and 4,100 dynamic fountain points. Signage uses generated 1024 × 128 canvases. The museum material repeats a generated 256 × 256 panel texture as a color and bump map. Other meshes use vertex colors. Progressive damage and interiors are future work.

## Controls and approximation limits

- The [Needle's 605-foot height](https://www.spaceneedle.com/facts-1) puts the tip at approximately 226 m NAVD88 on the local terrain, consistent with the 2021 returns. The [renovation brief](https://www.spaceneedle.com/wp-content/uploads/2018/08/Space-Needle-Renovation-Factsv3.pdf) describes the two visitor levels. Radial slices of the returns and a [historical crown photograph](https://commons.wikimedia.org/wiki/File:SpaceNeedleTopClose.jpg) informed the saucer silhouette.
- The arena's estimated 76 m NAVD88 crown and lower corners follow sampled roof elevations. The [engineering feature](https://www.aisc.org/globalassets/modern-steel/archives/2021/april2021.pdf#page=29) describes the support system. [MoPOP's architecture](https://www.mopop.org/about) informed the colors and curved shells. Their freeform contours are artistic approximations.
- The [monorail](https://www.seattlemonorail.com/about-the-monorail/) follows a smoothed alignment along Fifth Avenue. Piers have approximate spacing. The shuttle reverses near Westlake. The downtown terminal and timetable are omitted. The [campus tests](../../tests/campus.test.mjs) sample the width of the leading car at three heights through the museum.
- The [Science Center history](https://pacificsciencecenter.org/blog/pacsci-architecture-history/) and [city designation report](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/Landmarks/RelatedDocuments/pacific-science-center-designation.pdf#page=19) informed the five-foot panel rhythm and roughly 100-foot towers. The [glasshouse](https://www.chihulygardenandglass.com/about/glasshouse) is approximately 14 by 30 m with a 12.2 m ridge. The remaining venues are simplified massing studies, including the [Fisher terrace](https://www.seattlecenter.com/connect/book-an-event/rentals/facilities/).
