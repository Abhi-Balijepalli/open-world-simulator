# Seattle Center architecture

The Emerald City team wrote these exterior models as procedural Three.js geometry. The Apache-2.0 source files are in [src/campus.ts](../../src/campus.ts) and its sibling modules. They generate the meshes when the city loads and require no separate model downloads. The models share a single detail level. Meshes are batched per site and finish for frustum culling. Static physical meshes carry the `campusSolid` flag. The moving train, lettering, spray and beacon are visual effects.

## Measurements and rights

The [site table](../../src/campus-sites.ts) uses east and south offsets from 47.6205° N, 122.3493° W, before the 30° game rotation. Its rectangles exclude overlapping generic buildings. They are wider than some facades to handle multipart buildings. Placement uses the [campus map](https://www.seattlecenter.com/Documents/CampusMap/SC_map_color_05-05-2025.pdf), building outlines, USDA NAIP aerial imagery and the USGS King County point cloud. See [geographic sources and reproduction](../../data/SOURCES.md) for survey dates, licensing and coordinate transformations. Preserve attribution to © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [OpenMapTiles](https://www.openmaptiles.org/), City of Seattle, USGS and USDA. The underlying OpenStreetMap-derived data remain under ODbL 1.0.

The architectural links below supplied dimensions and visual references. No third-party photograph, map artwork, trademark graphic, sculpture or mural texture is bundled by these modules. The mural stage uses an original arrangement of colored panels. Signage uses facility names in plain type.

| Site | Triangles | Geometry bytes | Main details |
| --- | ---: | ---: | --- |
| Space Needle | 33,268 | 2,058,612 | Six curved beam assemblies, lifts, louvers, viewing decks, beacon, uplighting |
| Climate Pledge Arena | 15,438 | 855,560 | Ruled roof quadrants, tripods, atrium photovoltaics, skylight and entry plaza |
| [Memorial Stadium](stadium.md) | 43,550 | 2,682,408 | Construction-phase terraces, steel canopies, memorial wall and site equipment |
| Museum of Pop Culture | 21,110 | 659,036 | Six lofted metal surfaces, varied cladding, track passage |
| Guideway and train | 13,488 | 949,248 | Twin beams, 68 piers, four animated cars |
| Monorail station | 626 | 48,812 | Elevated platform, canopy and signage |
| Pacific Science Center | 42,004 | 2,493,656 | Five arches, two-level reflecting pools, exhibition halls, IMAX wing and dome |
| Armory | 12,616 | 898,120 | Pitched drill-hall roof, clerestories, mechanical plant and flanking towers |
| Chihuly glasshouse | 1,628 | 106,104 | Gabled roof and framing |
| Chihuly galleries | 158 | 12,308 | Low galleries and entrance canopy |
| Children's Theatre | 2,186 | 150,332 | Cylindrical foyer and fly tower |
| Fisher Pavilion | 638 | 49,748 | Terrace and recessed glazing |
| Mural Amphitheatre | 312 | 24,336 | Stage and panel backdrop |
| International Fountain | 17,976 | 489,924 | Terrain-fitted apron, steel dome and 32 jets |

Counts sum each mesh's indexed triangles and its vertex and index buffers, including the text quads. They exclude engine overhead, textures and 4,100 dynamic fountain points. Signage uses generated 1024 × 128 canvases. The museum material repeats a generated 256 × 256 panel texture as a color and bump map. A shared generated 128² single-channel texture adds concrete variation and pool ripples at the Science Center, Armory and arena. The stadium uses one 256² single-channel noise texture. Other meshes use vertex colors. Progressive damage and interiors are future work.

## Controls and approximation limits

- The [Needle's 605-foot height](https://www.spaceneedle.com/facts-1) puts the tip at approximately 226 m NAVD88 on the local terrain, consistent with the 2021 returns. The [renovation brief](https://www.spaceneedle.com/wp-content/uploads/2018/08/Space-Needle-Renovation-Factsv3.pdf) describes the two visitor levels. Radial slices of the returns and a [historical crown photograph](https://commons.wikimedia.org/wiki/File:SpaceNeedleTopClose.jpg) informed the saucer silhouette.
- The arena's estimated 76 m NAVD88 crown and lower corners follow sampled roof elevations. The [engineering feature](https://www.aisc.org/globalassets/modern-steel/archives/2021/april2021.pdf#page=29) describes the support system. [MoPOP's architecture](https://www.mopop.org/about) informed the colors and curved shells. Their freeform contours are artistic approximations.
- The [monorail](https://www.seattlemonorail.com/about-the-monorail/) follows a smoothed alignment along Fifth Avenue. Piers have approximate spacing. The shuttle reverses near Westlake. The downtown terminal and timetable are omitted. The [campus tests](../../tests/campus.test.mjs) sample the width of the leading car at three heights through the museum.
- The [Science Center history](https://pacificsciencecenter.org/blog/pacsci-architecture-history/) and [city designation report](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/Landmarks/RelatedDocuments/pacific-science-center-designation.pdf#page=19) informed the five-foot panel rhythm and roughly 100-foot towers. The [glasshouse](https://www.chihulygardenandglass.com/about/glasshouse) is approximately 14 by 30 m with a 12.2 m ridge. The remaining venues are simplified massing studies, including the [Fisher terrace](https://www.seattlecenter.com/connect/book-an-event/rentals/facilities/).


## Roof and courtyard measurements

Coordinates in this section use meters east and south of each site's local origin. The [survey source](../../data/SOURCES.md#roof-elevation-estimates) is the USGS King County 2021 point cloud. These estimates compare surface elevations with the DEM at the site center. Individual projections, ducts, paving, signs, benches and planting are approximations.

- The [Seattle designation report](https://www.seattle.gov/Documents/Departments/Neighborhoods/HistoricPreservation/Landmarks/RelatedDocuments/pacific-science-center-designation.pdf) describes six original Science Center buildings, arcades and two pools with eight petalled basins. The northwest, northeast and southwest halls have roof returns near 16.3, 16.5 and 15.8 m above the local origin. The long middle wings are about 10.4 m tall. The projection screen of the Laser Dome sits inside the rectangular southwest hall. The visible spherical cap belongs to the later east wing. A least-squares sphere fit to returns from 10–18 m high within 21 m on each side of (70, −44) puts its center at (69.28, −43.86), 12.03 m below grade with a 27.88 m radius. The new model keeps the low exhibition roof around it.
- The [Armory](https://www.seattlecenter.com/explore/attractions/armory) has a broad pitched roof. The median elevations in narrow strips above the hall rise from roughly 18.1 m at 21 m off axis to 22.6 m at the ridge. The facade and stepped mechanical wings use the same local frame.
- The [city's solar array presentation](https://www.seattle.gov/Documents/Departments/Neighborhoods/HistoricPreservation/Landmarks/LandmarksPreservationBoard/MeetingDocuments/ArenaCoA_newPVs_mech.pdf) informed the dark photovoltaic strips and central glazing of the arena atrium. The layout is illustrative.

The [roof tests](../../tests/campus-roofs.test.mjs) sample the physical surfaces with downward rays and check four draws per venue, including signs. The pool shader perturbs the environment reflection. The basins are static and the shallow pools retain the campus collision mesh.

## Space Needle glazing comparison

A [close view before](needle-before.jpg) and [the same camera after](needle-after.jpg) show the difference between full-floor emission and the revised dark glass with local ceiling strips. Both captures use the browser renderer at grid position (−39, −53), 152 m above terrain, yaw −0.63 and pitch 0.06. The [renovation fact sheet](https://www.spaceneedle.com/wp-content/uploads/2018/08/Fact-Sheet-Renovation-Construction.pdf) informed the 48 outward-leaning guard panel edges, with visible bench supports and low brackets. The rim hardware suggests the glass. The outer guard has no continuous transparent sheet. The roof uses [the restored white finish](https://www.longpainting.com/projects/space-needle/), with radial seams and shaded inner edges. Lobby framing and uplights are approximations. Lift cars remain stationary.

The Needle retains five mesh batches. Replacing some circular components with rectangular support members saves 1,380 triangles. The additional flat faces raise vertex and index storage by 309,816 bytes. The existing [collision tests](../../tests/landmark-collision.test.mjs) cover the open waist, mast and occupied floors.
