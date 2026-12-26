# Seattle street architecture and lighting

Open **M → Start from** to fly along Ballard Avenue, NW Market Street at 22nd Avenue NW or Fifth Avenue. Choose **Y** to inspect the scene without the instruments. The [browser inspection](../realism.md) captures those three views with a fresh profile and the local pilot disabled.

## Walls, roofs and window bays

The [district builder](../../src/buildings.ts) uses the existing geographic outlines and height selection. It fits whole window bays between corners and whole storeys below each eave. A narrow return receives a solid strip. A continuous plinth fills the gap below the local ground reference on steep streets. Building parts that use the same directed edge get separate render surfaces, recessed 9 mm per duplicate up to 72 mm. The outline used by collision and the damage journal stays in place. Near-coincident partial edges can still intersect.

Curtain wall, residential siding, office stone and masonry have separate layouts. One mask distinguishes glass, solid wall and metal or concrete trim. The renderer samples mortar relief and roughness on exposed masonry. The original 1024 × 1024 maps for [Red Brick 03](https://polyhaven.com/a/red_brick_03) by Rob Tuytel are [CC0](https://polyhaven.com/license). Albedo, OpenGL tangent normal and packed occlusion, roughness and metalness together add 1,812,664 source bytes. See the [manifest](manifest.json) for hashes.

[Roof geometry](roofscape.md) adds pitched roofs, fascia, occasional chimneys and stepped parapets. The architectural forms are estimates. The [directory](../../data/SOURCES.md#building-context-and-storefronts) lists mapped public businesses. Signs on [Ballard Avenue](ballard-historic.md) and [Pike Place](pike-place.md) include individually placed names. Elsewhere, a nearby pin is projected onto one street-facing wall of its matched outline. If several names compete for the same bay, the closest point wins. Unidentified bays carry general categories. Window displays and lighting patterns are illustrative.

[Building context](../../src/buildingContext.ts) guides the estimated colors of untagged walls, including cedar siding, masonry and curtain glass. Mapped wall colors take priority. Credible level counts align the window bays and floor bands. A subset of mid-rise buildings gains projecting pilasters, railings and inset panels. Those pieces use the district detail batch and follow damage and repairs. The physical collision envelope follows the footprint and major roof fixtures.

The street references included the [City of Seattle Ballard corridor survey](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/HistoricDistricts/BallardAvenue/2023/BLD070623SDOTPP.pdf#page=21), [SDOT street photos](https://www.flickr.com/photos/sdot_photos/albums/72157687161757993/) and the [Waterfront Park overview](https://www.seattle.gov/parks/allparks/waterfront-park). A shared procedural texture gives asphalt, concrete, patches and gravel their fine wear in WebGPU and WebGL 2. Streets use an estimated wear pattern. There is no survey of individual cracks.

## Building finishes

Choose **M → Start from** and press **Y** for the scenic camera. **Bellevue Avenue** faces a [brick building](https://www.openstreetmap.org/way/295930174) tagged `#9b3636`. **Westlake Avenue** shows plaster tagged `#708090`. **Ballard rooftops** looks across NW 61st Street. The renderer converts mapped colors to linear light and adjusts them for the underlying material. Shadows, reflections, surface grain and exposure affect the displayed color.

The [three source tables](../../data/SOURCES.md#building-finishes) follow the original outline order. After landmark exclusions, the bundled map contains 41,453 rendered building records. Of those, 682 have OpenStreetMap wall information, including 205 with a color tag. Another 472 use city masonry inventory records as structural hints. Aerial samples supply roof colors on 14,870 buildings. The two sets overlap. Replacing the central outlines locally leaves the northern records in place.

On Ballard Avenue, one outline covers about 92 m of frontage. The [wall layout](../../src/buildingFinishes.ts) splits it at six groups of window bays. City records describe [painted gray brick at 5419–5421](https://web.seattle.gov/DPD/HistoricalSite/QueryResult.aspx?ID=2147015914), [stucco on the Vik Apartments](https://web.seattle.gov/DPD/HistoricalSite/QueryResult.aspx?ID=2147015916) and [brick at the Hopkins Block](https://web.seattle.gov/DPD/HistoricalSite/QueryResult.aspx?ID=2147015917). Section boundaries and exact shades are estimates. The whole block still shares a collision outline and damage record.

The photographed surfaces are representative samples. [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding) by Dimitrios Savva, [Concrete Wall 001](https://polyhaven.com/a/concrete_wall_001) by Dimitrios Savva and Rico Cilliers, and [Grey Roof 01](https://polyhaven.com/a/grey_roof_01) by Rob Tuytel add 1,067,036 source bytes under [CC0](https://polyhaven.com/license). The renderer shares these textures across districts. The window mask separates paint from glazing and trim on opaque walls. A fracture preserves the surviving wall tints, including the split street face. Repair restores the original geometry.

## Glass and light

The [Kerry Park sunset sequence](https://www.lightandmatter.org/2009/general-photography-articles/photo-expeditions/seattle-skyline-changing-light/)
and a [view of the downtown waterfront from Elliott Bay](https://downtownseattle.org/2025/03/psbj-opinion-how-city-and-county-leaders-are-authoring-seattles-comeback/)
guided the contrast between low direct sunlight and cool sky fill. The
photographs serve as visual references. The game computes the lighting
from the sun direction, surface normals, camera and city geometry.

- The [time and weather presets](../../src/skyPresets.ts) raise the sun from about 3° at sunset to 12° at golden hour and 29° in the afternoon. The same sun direction controls the shadow map, cloud highlights, reflections on the bay and glints in the windows. Streetlamp halos and pools of light fade in brighter conditions.
- WebGPU and WebGL 2 share a [haze model for distant terrain](../../src/ridgeLight.ts). The marine layer thins with elevation, so upper ridges and the snow on Mount Rainier stay visible above the haze in clear weather.
- West-facing glass catches a narrow amber reflection when the viewing angle lines up. The roof field checks for buildings between the glass and the sun out to a camera distance of 4.6 km. The detailed reflection blends into a simpler sky reflection between 1.45 and 2.15 km. Marine mist softens the highlights.
- Suites share light levels and color temperature across two to seven bays. Apartments skew warmer. When a bay becomes smaller than a pixel, the shaders blend toward the mean light level for the floor type to limit flicker during flight. The room plans are illustrative.
- The flight map includes tracking targets for [The Pioneer Collective](pioneer-collective.md) in Ballard and [SIFF Cinema Uptown](anne-landmark.md) in Lower Queen Anne. [Slate Apartments](slate-apartments.md) is visible from 17th Avenue W in Interbay without a dedicated map marker. The shop routes include 14th Avenue NW, West Dravus and the Galer Street end of Queen Anne Avenue N.
- The map also includes the [Seattle Aquarium](aquarium.md), [Elliott Bay Park](elliott-bay-park.md), [Pier 86 and Smith Cove](smith-cove.md) and [Balmer Yard](balmer-yard.md). The park covers the connected shore paths at Myrtle Edwards and Centennial.
- The [Queen Anne views](queen-anne.md#terrain-and-viewing-positions) show the hill in profile, the climb from Prospect and the skyline from Kerry Park.
- At close range, rays intersect simple rooms behind the upper windows. Displays use a recessed view of an interior texture behind fixed door hardware, framing and signs. Objects behind the glass have no physical collision or walkable rooms.
- A 4096 × 4096 field covers 12,288 m of the rotated city grid. Its channels hold roof height, base elevation and material class. Realistic and Ultra sample that field along a reflected ray for nearby buildings and use the sunset panorama for open sky. These are approximate reflections. They omit individual moving actors and fine trim.
- Warm and cool displays illuminate the approach to the door. A moving 240 m square texture also marks foundation shadows and the paved zone between a shop and the sidewalk. It moves in 30 m increments, with a continuous fade between 73 and 100 m from the eye. Windows, doors and signs share the host building’s damage range. A strike removes the display light with the exterior. A repair restores both.
- The [traffic routes](../../src/shopTraffic.ts) use existing road profiles. Six circuits add 61 moving cars, 75 parked cars and 215 pedestrian routes across selected blocks. Instance counts depend on camera position. Walkers turn at obstructions and stay on their sidewalk segment. Steep or obstructed façades may have no storefronts.
- The [boot jets](../../src/thrusters.ts) track the two animated nozzles independently. Output responds to flight load, boost, altitude and immersion. Near the ground, the glow follows terrain and pavement within five metres of the nozzles. Elevated rooftops and over-water bridge decks are outside the ground projection. The compatible pilot model remains local.

## Verification

The [neighborhood damage test](../../tests/neighborhood_damage.py) fires at The Pioneer Collective, Slate Apartments, SIFF Cinema Uptown, Pier 59, the Ocean Pavilion and the Pier 86 grain elevator. It checks the site and roof first, follows each building through collapse, then verifies full repair. It runs in a separate browser profile on the development server.

```sh
python3 tests/neighborhood_damage.py http://127.0.0.1:5173/ --renderer webgpu
python3 tests/neighborhood_damage.py http://127.0.0.1:5173/ --renderer webgl
```

The [realism test](../../tests/realism.py) records the renderer, 35 views and timed frames. It probes local warm and cool light 94 cm outside the glass and fires a real simulation projectile at a Ballard shop. In the 24 December WebGPU run, the selected panel measured 175 before impact, 0 after impact and 175 after repair. These texture channel values range from 0 to 494. The test does not measure illuminance in lux.

The following measurements are short browser frame samples from Chromium 145 on the Apple M5 Pro. They use Realistic quality at 1440 × 900 without the private character and exclude initial load and frame capture.

| Start | WebGPU FPS | WebGPU p95 | WebGL 2 FPS | WebGL 2 p95 | Display panels within 36 m |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ballard Avenue | 120.1 | 9.7 ms | 120.0 | 9.5 ms | 28 |
| Fifth Avenue | 90.4 | 21.6 ms | 57.7 | 19.6 ms | 57 |
| Market Street | 120.0 | 9.8 ms | 120.6 | 9.1 ms | 39 |

For regression checks, run `npm test` and the [browser inspection commands](../realism.md#repeat-the-checks). Review the frames at full size for reflections, corner alignment, visible contact and light spill. The numerical checks cover selected locations and cannot establish a photographic match for the whole city.
