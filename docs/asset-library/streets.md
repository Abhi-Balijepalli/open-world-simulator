# Seattle Center street detail

The [Seattle Center network](../../src/urbanNetwork.ts) models 206 open-air street links totaling 20.01 km, including 856 m of Broad Street. The centerlines and widths come from the [City of Seattle street export](../../data/SOURCES.md#municipal-streets). The vehicle layer skips tunnels, freeway ramps and pedestrian space inside the campus. [Other downtown streets](distant-streets.md) use a separate terrain shader.

A zero width in the export means the measurement is missing. The usual fallback is 9 m. On Broad Street the 22.3 m link between Fourth Avenue N and John Street borrows the 15.5 m width of both adjoining links. This estimate applies only to the local street model. The source record still reads zero and the chart uses 9 m. See the [corridor alignment checks](../geographic-controls.md#broad-street-controls) for remaining uncertainty.

## Broad Street at Denny Way

The old square sidewalk ends extended across traffic lanes at this oblique crossing. The [curb layout](../../src/curbLayout.ts) now fits each side of the approach separately and moves the crossing behind the longer corner. The images use the same camera. Lighting and traffic also changed between captures.

| Before | Fitted corners and ramps |
| --- | --- |
| ![Straight sidewalk ends overlap the driving lanes at Broad and Denny](broad-denny-before.webp) | ![Curved sidewalks now clear the junction and meet the marked crossings](broad-denny-after.webp) |

To repeat this view, use Realistic at 1440 × 900, hide the HUD and suit, and look down from local X −183 m, Z 131 m at 36 m above the terrain. Set yaw to 0 and pitch to −1.33 radians. Both captures used Chromium on an Apple M5 Pro via ANGLE Metal.

## Curb and ramp geometry

The district has 344 modeled curb connections. Typical sidewalks are 3.1 m wide. A nominal 3.8 m corner radius accommodates that width. The curb rises 12 cm above the street and drops to 8 mm at a marked ramp. Very short links, shallow forks and split approaches can lack a connecting corner. Traffic islands, curb dimensions, tactile panels, paint and signal locations still need field verification.

The [paving meshes](../../src/urbanSurface.ts) follow the edges and diagonals of the 4 m [USGS 3DEP terrain grid](../../data/SOURCES.md#terrain-and-aerial-photography). Bare-earth elevations omit decks and excavations. The two shadow-receiving meshes contain 142,582 asphalt and 206,669 sidewalk and plaza triangles. The pilot's [ground contact](../../src/sidewalkContact.ts) samples the highest supporting triangle, including the sloped ramps. Vertical curb faces do not block lateral movement.

Signals and traffic stops use the same crossing setback. The model places signals where at least one road is 13 m wide or wider and at least 17 m of the link remains between setbacks. A larger corner alone cannot trigger a new signal. Run `node --experimental-strip-types --test tests/curb-layout.test.mjs tests/sidewalk-contact.test.mjs tests/urban.test.mjs` to check widths, corner continuity, signal placement, ground contact and traffic.

## PBR maps

Rob Tuytel created both 1024 × 1024 texture sets for Poly Haven. The bundled JPEGs were downloaded on 2026-12-24 under [CC0](https://polyhaven.com/license). The [asset manifest](manifest.json) records checksums. The project supplies the street geometry and shaders under [Apache-2.0](../../LICENSE).

| Asset | Source | File in assets/infrastructure/roads | Bytes |
| --- | --- | --- | ---: |
| Asphalt 02 albedo | [Poly Haven](https://polyhaven.com/a/asphalt_02) | asphalt_02_diff_1k.jpg | 731707 |
| Asphalt 02 normal | [OpenGL](https://api.polyhaven.com/files/asphalt_02) | asphalt_02_nor_gl_1k.jpg | 1240122 |
| Asphalt 02 roughness | [Packed ARM](https://api.polyhaven.com/files/asphalt_02) | asphalt_02_arm_1k.jpg | 296770 |
| Concrete Floor 02 albedo | [Poly Haven](https://polyhaven.com/a/concrete_floor_02) | concrete_floor_02_diff_1k.jpg | 776097 |
| Concrete Floor 02 normal | [OpenGL](https://api.polyhaven.com/files/concrete_floor_02) | concrete_floor_02_nor_gl_1k.jpg | 192757 |

The [texture loader](../../src/streetTextures.ts) shares the asphalt and concrete color maps with downtown streets. Asphalt repeats every 3 m and concrete every 2 m. The renderer requests up to 16× anisotropic filtering for low viewing angles. On Balanced and higher, the [pavement shader](../../src/pavementShader.ts) samples the same color and normal scans a second time at a rotated 0.93 m repeat, about 1,100 texels per meter. This fine layer fades between 29 m and 98 m from the camera. The source images remain 1K.

Lane stripes, arrowheads, utility covers, drainage slots, tactile studs and pavement joints follow the local road coordinates. Tire wear and repairs vary the asphalt color and roughness. Surface markings and small hardware are visual details. Their patterns may repeat and their placement is approximate.

The [close-up finish](../../src/groundFinish.ts) draws on [Seattle Standard Plan 420](https://www.seattle.gov/documents/departments/spu/construction-resources/standards-guidelines/specs-plans_archive/2011_standard_plans.pdf#page=164) for the contrast between the broom texture across a sidewalk panel and the smooth, troweled margins. Weathered cuts and a slight shift in concrete color separate adjoining pours. Asphalt has bitumen seals between paving runs and loose aggregate along the curb. Both renderers reuse the existing wear texture for these details. The patterns are procedural estimates.

## Street activity

Original procedural meshes, lighting shaders, sign lettering and animation are under Apache-2.0. Traffic uses three connected circuits over approximately 7.28 km of SDOT centerlines, with some routes using opposite lanes of a shared street. The centerline chain has to connect before any car can use it. The visual signal cycle and vehicle controller alternate phases every 16 seconds. Cars in the same lane scale their braking distance to speed, stop ahead of marked crossings and maintain 6.4 meters of center spacing. The route tests cover a five-minute simulation at 100 ms steps and sample turns at two-meter intervals.

The painted curbside parking, visitors and moving car instances are culled by quality level and camera distance. A separate translucent batch simulates contact shadows. Each first-party procedural asset is constructed at startup, so it has no external model payload. The stall banks beside Broad Street and Denny Way follow the positions in the bundled corridor aerial image. Lane paint, vehicle liveries, occupants, direction restrictions, individual street fixtures and timing are visual reconstructions. Street furniture and vehicles have no player collision, intersection reservation or damage model.

## Baskets and litter

The [open steel baskets](../../src/basket.ts) use the same positions for rendering and optional disposal. The bundled map has 781 baskets inside the playable margin and 1,528 [pieces of litter](../../src/litterModels.ts) near them. They follow the modeled sidewalks and shopping streets. Locations are estimated. The [street guide](../vertical-slice.md#street-clutter) includes three sidewalk viewpoints.

The [placement pass](../../src/curbClutter.ts) uses street directions, curb setbacks, building outlines, trees and nearby furniture. On the bundled map, 231 spots have a [commercial dumpster](../../src/dumpster.ts) and 496 other spots have [discarded packaging](../../src/cardboard.ts). Large groups stay at least 34 m apart. An uneven pad or a missing stretch of pavement excludes a dumpster. The positions and contents are illustrative. Importing replacement buildings can change them.

[Leaves, receipts, wrappers and crushed bottles](../../src/gutter.ts) collect in small patches near the curb, poles, drains and bus stops. The active radius ranges from 13 to 33 m for these pieces and 32 to 84 m for the larger groups. [Pavement scuffs](../../src/curbWear.ts) share one procedural texture. All these meshes and markings are original. No additional asset downloads are required.

Grounded pilots and chase cameras use an oriented box around each dumpster. The box stays level even on a slight slope. Pedestrians follow a short detour where the sidewalk has room. Flight through a dumpster, contact with the smaller props and damage to the containers are outside this collision model.

The renderer uses one instanced mesh each for the basket area bags, cans, cartons, cups and contact shadows. Their display radius ranges from 28 to 68 m. Settled groups reuse their GPU buffers until the nearby set changes. [Jet wash and landing impulses](../../src/litterMotion.ts) move loose pieces up to 1.4 m from their original positions. The simulation checks pavement height and obstacle clearance. Loose items do not collide with each other.

## Open campus promenades

The 15 promenade chains total 1.83 km. They reference specific records of [the ODbL walking network](../../data/SOURCES.md#openstreetmap-walking-network), © OpenStreetMap contributors. Review the links in `src/urbanNetwork.ts` when updating that database because the tile output lacks feature classification. The links were visually checked against the corridor aerial and sampled against the building outlines and custom landmark footprints. Paths that appeared to pass underneath a roof or directly into another structure were left out. Path widths, pavers, benches and illuminated bollards are illustrative. A sharp turn can still bring a walker close to foliage or a fixture.

There are 266 street visitors and 82 campus visitors. Their two-link leg solver anchors the supporting foot, lifts the returning foot and bends the knee. A combined body scale and cadence controls stride length. The walker meshes share prototype geometry and are removed beyond the quality-dependent viewing range. The pedestrian simulation stays on its designated block or promenade. It does not plan crossings or avoid other visitors.


## Vehicle assets

Four original four-wheel prototypes use the district's 1:1 meter coordinates and face local negative Z. Their high-detail shells use connected shoulder, cabin and fender patches. Per-part shader channels separate lacquer, tinted glass, chrome, rubber, illuminated strips and braking lamps. The glass simulates tint and reflective glare with the project's shared HDR sky, without an interior. A moving wheel tracks the road grade at its own axle and spins by traveled distance.

| Original procedural asset | Near triangles | Distant triangles |
| --- | ---: | ---: |
| Sportback body | 7,452 | 216 |
| Utility body | 7,600 | 216 |
| Grand tourer body | 9,408 | 368 |
| [Municipal pickup](../../src/urbanPickup.ts) with cargo | 9,676 | 218 |
| Wheel, each | 648 | 80 |

Eight parked and four moving pickups share the existing traffic pools. The open beds contain tied bags and cones. Their tree and wave door emblem is original artwork. Stops and vehicle assignments are illustrative.

The renderer switches vehicle detail at 26, 44, 63 or 92 meters depending on preset. The 131 moving and 302 parked vehicles share their meshes. Occupancy and paint are seeded for reproducible captures. Signal timing and route spacing are simulated, with no cross-route collision avoidance. All models are generated from source code with no additional binary payload or texture downloads.


The [grand tourer](../../src/urbanCoupe.ts) is an original 4.59 m two-door coupe available in copper and blue. Its near and distant body meshes use common section curves. The near version includes a recessed nose, projector headlamps, crest, raised plate lettering, flush handles, inset side ducts, quarter windows, a rear lip and diffuser. Both levels fit the same wheelbase, suspension transforms and headlight beams as the other cars. Launch the browser with the development QA hook and face the parked copper coupe at X −123.838 m, Z 120.845 m from the Broad Street sidewalk.
