# Seattle Center street detail

The game projects the [City of Seattle](https://data.seattle.gov/) centerlines and street widths documented in [map sources](../../data/SOURCES.md) directly onto the 3DEP mesh. Its 206 open-air SDOT line records around campus and along Broad Street cover approximately 20 km of centerlines. A downtown block includes many more surface meters than its geographic extent. Underground ramps and internal Seattle Center paths are excluded from vehicular surfacing. SDOT zero-width records use the same nine-meter fallback as the chart. Existing municipal distribution terms still apply.

Roads, profile edges, grade changes, sidewalk ramps, stripes and tactile warnings are original geometry and shaders under Apache-2.0. They reconstruct plausible street details rather than a survey of individual markings. Grade comes from the bare-earth terrain, with no overrides for decks or excavation. Each polygon is clipped on the DEM cell edges and diagonals. The surfaces receive shadows. The underlying DEM is the collision model, so the 12 cm curb relief is visual.

## PBR maps

These original 1024² JPEGs by Rob Tuytel downloaded on 2026-12-24 are [CC0](https://polyhaven.com/license). Attribution is optional. The links include the full download metadata and file checksums. Every texture here uses mipmaps with anisotropic sampling. No collisions or mesh levels apply to the maps.

| Asset | Source | File in assets/infrastructure/roads | Bytes |
| --- | --- | --- | ---: |
| Asphalt 02 albedo | [Poly Haven](https://polyhaven.com/a/asphalt_02) | asphalt_02_diff_1k.jpg | 731707 |
| Asphalt 02 normal | [OpenGL](https://api.polyhaven.com/files/asphalt_02) | asphalt_02_nor_gl_1k.jpg | 1240122 |
| Asphalt 02 roughness | [Packed ARM](https://api.polyhaven.com/files/asphalt_02) | asphalt_02_arm_1k.jpg | 296770 |
| Concrete Floor 02 albedo | [Poly Haven](https://polyhaven.com/a/concrete_floor_02) | concrete_floor_02_diff_1k.jpg | 776097 |
| Concrete Floor 02 normal | [OpenGL](https://api.polyhaven.com/files/concrete_floor_02) | concrete_floor_02_nor_gl_1k.jpg | 192757 |

Use the albedo and normal fields at a three-meter repeat on the asphalt and two meters on the sidewalk. Local lane paint, expansion joints and wear use continuously interpolated arc-length coordinates. No downloading is required at runtime beyond the bundled files.

## Street activity

Original procedural meshes, lighting shaders, sign lettering and animation are under Apache-2.0. Traffic uses three connected circuits over approximately 7.28 km of SDOT centerlines, with some routes using opposite lanes of a shared street. The centerline chain has to connect before any car can use it. The visual signal cycle and vehicle controller alternate phases every 16 seconds. Cars in the same lane scale their braking distance to speed, stop ahead of marked crossings and maintain 6.4 meters of center spacing. The route tests cover a five-minute simulation at 100 ms steps and sample turns at two-meter intervals.

The asphalt and sidewalk are two shadow-receiving meshes of 126,147 and 176,726 triangles respectively. The painted curbside parking, visitors and moving car instances are culled by quality level and camera distance. A separate translucent batch simulates contact shadows. Each first-party procedural asset is constructed at startup, so it has no external model payload. The stall banks beside Broad Street and Denny Way follow the positions in the bundled corridor aerial image. Lane paint, vehicle liveries, occupants, direction restrictions, individual street fixtures and timing are visual reconstructions. Street furniture and vehicles have no player collision, intersection reservation or damage model.

## Open campus promenades

The 15 promenade chains total 1.83 km. They reference specific records of [the ODbL walking network](../../data/SOURCES.md#openstreetmap-walking-network), © OpenStreetMap contributors. Review the links in `src/urbanNetwork.ts` when updating that database because the tile output lacks feature classification. The links were visually checked against the corridor aerial and sampled against the building outlines and custom landmark footprints. Paths that appeared to pass underneath a roof or directly into another structure were left out. Path widths, pavers, benches and illuminated bollards are illustrative. A sharp turn can still bring a walker close to foliage or a fixture.

There are 266 street visitors and 82 campus visitors. Their two-link leg solver anchors the supporting foot, lifts the returning foot and bends the knee. A combined body scale and cadence controls stride length. The walker meshes share prototype geometry and are removed beyond the quality-dependent viewing range. The pedestrian simulation stays on its designated block or promenade. It does not plan crossings or avoid other visitors.


## Vehicle assets

Three original four-wheel prototypes use the district's 1:1 meter coordinates and face local negative Z. Their high-detail shells use connected shoulder, cabin and fender patches. Per-part shader channels separate lacquer, tinted glass, chrome, rubber, illuminated strips and braking lamps. The glass simulates tint and reflective glare with the project's shared HDR sky, without an interior. A moving wheel tracks the road grade at its own axle and spins by traveled distance.

| Original procedural asset | Near triangles | Distant triangles |
| --- | ---: | ---: |
| Sportback body | 7,452 | 216 |
| Utility body | 7,600 | 216 |
| Grand tourer body | 9,408 | 368 |
| Wheel, each | 648 | 80 |

The renderer switches vehicle detail at 26, 44, 63 or 92 meters depending on preset. The 87 moving and 244 parked vehicles share their meshes. Occupancy and paint are seeded for reproducible captures. Signal timing and route spacing are simulated, with no cross-route collision avoidance. All models are generated from source code with no additional binary payload or texture downloads.


The [grand tourer](../../src/urbanCoupe.ts) is an original 4.59 m two-door coupe available in copper and blue. Its near and distant body meshes use common section curves. The near version includes a recessed nose, projector headlamps, crest, raised plate lettering, flush handles, inset side ducts, quarter windows, a rear lip and diffuser. Both levels fit the same wheelbase, suspension transforms and headlight beams as the other cars. Launch the browser with the development QA hook and face the parked copper coupe at X −123.838 m, Z 120.845 m from the Broad Street sidewalk.
