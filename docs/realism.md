# Check Seattle at street level

[City tour and map comparison](asset-library/city-tour.md) · [Space Needle terrace](asset-library/needle-terrace.webp) · [Broad Street low pass](asset-library/broad-webgpu.webp) · [Survey and collision notes](asset-library/campus.md#space-needle-survey-and-browser-views)

## Try it in a browser

Start with `npm ci` and `npm run dev`. Append `?renderer=webgpu&inspect` to the printed loopback URL. The camera starts on the sidewalk in scenic mode. Walk with **WASD**, climb with **Space**, and press **Y** to resume the regular camera and tools. Press **K** to toggle the live panel. Use **M → Start from** to visit the Broad Street crossing, low pass, Space Needle crown or observation deck.

| URL option | Scene | Street particles |
| --- | --- | --- |
| Default | WebGL 2 | WebGPU compute when available, otherwise CPU |
| `?renderer=webgpu` | Native WebGPU, with WebGL 2 fallback if initialization fails | Same device for rendering and simulation when available |
| `?renderer=webgl` | WebGL 2 | CPU |
| `&inspect` after a renderer option | Scenic camera and live panel | Unchanged |
| `&start=ballard-avenue` | Shop windows, doors and street activity | Unchanged |
| `&start=fifth-avenue` | Downtown façades and traffic | Unchanged |
| `&start=fifth-and-union` | Walk past the Fifth Avenue and Union Street signs | Unchanged |
| `&start=ballard-and-22nd` | Oblique street signs and storefronts on Ballard Avenue NW | Unchanged |
| `&start=market-street` | Brick corner at NW Market and 22nd | Unchanged |
| `&start=interbay-to-ballard` | Level northbound flight over 15th Avenue | Unchanged |

The renderer badge reports the active backend. The particles row reports its own backend. **P → Settings** can switch rendering APIs by reloading. Use a loopback server or HTTPS for WebGPU. For a static site, run `npm run build` and serve the contents of `dist/` at the origin root. Run `npm run preview` to check the build locally. The title and loading screens use a [sunset view captured in the game](asset-library/emerald-dusk.webp). Play starts the heavy downloads. The loader waits for the initial terrain, paving, building and sky textures, optional pilot, scene shader compilation and the first GPU frame. New effects, camera views and quality settings can still trigger additional shader work. No remote rendering service is required.

The static build accepts a compatible local GLB through Settings. The [private pilot](vertical-slice.md) stays outside the build. See [geography and licensing](geographic-controls.md) before distributing the data.

## Survey the city

Try **M → Start from → Fifth and Union**. The radar shows **5TH AVE** and the distance to **UNION ST**. Press **V** to read both signs in the helmet. At **Ballard and 22nd**, the two sign blades follow the oblique bearings of the intersecting streets. Signpost positions come from road widths and estimated sidewalk clearance. The map contains no survey of individual signposts.

The HUD uses the same street endpoints as the signposts. On wide screens it shows the nearest cross street within 120 m when flying below 55 m above grade or walking. Distances are horizontal to the junction center and include streets behind the pilot. The zoomed minimap uses a small set of nearby labels to leave the heading marker visible.

The façades use baked panel joints, masonry, sills and rain streaks. Near glass has 16 room layouts with varied lamps, shelving, plants and blinds. These details fade with distance. Each room is a visual effect behind a pane. The [business directory](../data/SOURCES.md#building-context-and-storefronts) uses mapped names. Storefront widths, window displays and interiors are estimates.

Press **M**, enter a Seattle street name and select **Fly here** for an approach above traffic. The destination follows the nearest available section, with enough room for the pilot and chase camera. **Track** can still point to a mapped street without moving the pilot. Try `?renderer=webgpu&section=3061` on Ballard Avenue or `?renderer=webgpu&section=535` beneath the buildings over Convention Place.

With Vite running on port 5173 and Python Playwright installed, run the full survey in a fresh browser context.

```sh
python3 tests/city_audit.py --url http://127.0.0.1:5173/ --renderer webgpu
python3 tests/city_audit.py --url http://127.0.0.1:5173/ --renderer webgl --output test-results/city-audit-gl
```

Open `test-results/city-audit/index.html` to inspect the map, filter by street or section number, and see six captures. To use the flight links, serve the folder at `/city-audit/` alongside a build at `/`. The companion `report.json` includes a row for each municipal record, flagged coordinates and the active rendering API. The test fails if it finds a bad footprint, a sampled roof or road conflict, a blocked passage or a browser error.

On December 25 the WebGPU and WebGL 2 surveys each checked 41,453 active buildings, 6,417 street records and 405,854 land samples on road centerlines within the flight area. The samples are spaced at most 1.5 m apart on each source segment. Of the street records, 206 use the campus road mesh, 6,027 use terrain profiles, and 184 are excluded from these two ground layers. For example, tunnels, historic campus rights of way and over-water links require separate treatment. The street picker found 5,656 sections with an approach that passed the grade, pilot clearance and camera sightline checks. On Aurora Avenue N at the SR 99 cut, the ground collider follows the bridge deck. The trench beneath the deck has no separate flight passage yet. The scan checked 272 pilot and camera traversals and 295 vertical probes under 21 overhead building parts. It found no obstruction at those probes.

The sidewalk network supports 18,701 scheduled walkers on 4,400 sections along 590 named streets. Another 73 follow routes at Pike Place and 30 cross the Aquarium plaza. The renderer animates nearby residents within the selected quality budget. These walkers turn around on their own block. The site survey counts 12,779 modeled streetlamps and 2,830 pairs of crossing signs. Lamps share physical positions with shading on the ground and the pilot. The fixture positions, room lighting, curtains, vehicle movements and pedestrian schedules are inferred. The scan tests geometry, clearance and rendering behavior. It cannot verify the appearance of every address or all possible sidewalk and lane-edge conflicts.

For the optional local pilot, run `python3 tests/pilot_flight.py http://127.0.0.1:5173/ --webgpu` and repeat without `--webgpu`. The script tests brake recovery from freefall, exhaust attachment, both camera views, water entry, landings, weapons and the altitude limit without storing the pilot or its image.

## Read the measurements

- **Frames** reports mean FPS and the 95th percentile of the last 119 frame intervals. The panel skips pauses over half a second. At 60 FPS a frame takes 16.7 ms.
- **Surface** uses the upper pavement triangle where present, then the same road and sidewalk profiles as the terrain shader. Clearance is relative to the ground below the pilot. A rooftop or elevated deck can therefore show a large clearance.
- **Planted feet** and **Rolling tires** show how many supports were checked within 70 m and the largest absolute vertical gap at the sample time. The panel flags shoes from 40 mm and tires from 25 mm. These are project review thresholds. Lifted feet and parked cars are excluded.
- **People walking**, **Buildings / damaged sites**, **Home doors / shop panes** and **Streetlights** count nearby simulated features within 70 m of the camera. Building distance uses the footprint edge and height. These counts can include objects behind you or behind a wall. A damaged site can be standing or collapsed. Home doors and display panes count undamaged, detailed frontages.
- **Particles** shows live, nearby dust, grit and leaves. The next row totals rebounds recorded on those currently visible particles. It can go down when they settle or leave the camera range. Footfalls, tires, touchdowns and low jets supply motion. The 1,536 slots use substeps of at most 1/90 second with drag, wind, gravity and damped impacts. A local tangent plane approximates the nearby slope for the short particle lifetime. Building debris runs in a separate simulation.

## Repeat the checks

The Broad Street test descends in flight mode because scenic mode suppresses pilot effects. It checks for impact emissions during descent and for 1.02 m of clearance at touchdown before returning to scenic mode for the pavement image.

Install Python Playwright and its Chromium browser, or set `CHROMIUM_PATH`. Run the first four commands against the development server. The final command uses the preview server and accesses only the game UI.

```sh
python3 tests/realism.py --url http://127.0.0.1:5173/ --renderer webgpu --output test-results/realism-webgpu
python3 tests/realism.py --url http://127.0.0.1:5173/ --output test-results/realism
python3 tests/realism.py --url http://127.0.0.1:5173/ --renderer webgl --output test-results/realism-cpu
python3 tests/needle_flight.py http://127.0.0.1:5173/ --webgpu --screenshots test-results/needle-webgpu
python3 tests/webgpu_browser.py http://127.0.0.1:4173/
```

Open the generated `index.html` next to `report.json` and the captures. The report samples contact geometry over time within 42 m and compares the **95th percentile** with the review thresholds. The live panel can catch a brief outlier that the percentile misses. Compare the two walking frames for shoe sliding and the two traffic frames for wheel contact, car motion and halos behind walls. Inspect street paint at grazing angles and the full-resolution terrace for edge shimmer. Passing checks establish that these systems run and meet the sampled tolerances. Judging visual realism still requires viewing the captures.

## Local verification on 24 December 2026

Chromium 145.0.7632.6 ran on an Apple M5 Pro with hardware acceleration. At 1440 × 900, the Realistic WebGPU run passed 25 checks without console warnings. Thirteen 1.1-second samples recorded p95 frame intervals from 10.0 to 15.3 ms. This measures browser frame delivery. It excludes the private pilot, screenshots, upload time and initial shader compilation.

- The [new street views](asset-library/architecture.md) measured 120.0 FPS on Ballard Avenue, 119.8 FPS at NW Market Street and 80.7 FPS on Fifth Avenue. The Ballard shop lost its light after a strike and recovered it on repair.
- Planted shoes measured 2.3 mm at p95 over 40 samples. Tires measured 3.9 mm over 640 samples. The independent GPU and CPU solvers agreed on 26 snapshots of a 35-particle ring buffer with four rebounds apiece, zero drops and maximum absolute component error 0.0000062.
- On the Seattle Center lawn, 10,315 sampled grass clumps were rooted within 5 cm below the terrain. The traffic check found 52 rolling wheel observations near Interbay and 44 by Ballard Bridge within 160 m of the camera. This verifies motion and rotation. The check for wheel-to-pavement gaps uses Broad Street.
- The [northbound flight](north-geography.md) maintained 139 m elevation with **W** and **Shift** held. The district label changed from Interbay through Salmon Bay to Ballard in 6.30 seconds, averaging about 120 animation frames per second. Fog and return controls worked at both the north and south edges in WebGPU and WebGL 2.
- A separate run with the private pilot at 1440 × 900 sampled 83 FPS in chase view and 81 FPS in helmet view near Seattle Center. The Interbay flight sampled 120 FPS in chase above Salmon Bay and 117 FPS in the helmet over Ballard. These short spot checks use the live panel. View direction and scene complexity changed between samples.

The earlier Seattle Center resolution test used a 1440 × 900 viewport at 2× device scale. It sampled 90 frame intervals per view after settling. These measurements exclude the pilot, image capture and initial shader compilation.

| WebGPU view | Drawing buffer | FPS | p95 in ms |
| --- | --- | ---: | ---: |
| Seattle Center | 1944 × 1215 | 77.0 | 14.4 |
| Broad Street | 1944 × 1215 | 69.9 | 15.9 |
| Crown | 2880 × 1800 | 65.6 | 17.5 |
| Skyline through terrace glass | 2880 × 1800 | 56.7 | 20.0 |
| Crosswalk | 2880 × 1800 | 62.7 | 18.5 |
| Low pass | 2880 × 1800 | 50.4 | 34.9 |

A fresh static preview of the northern expansion on loopback reached the first view in 9.0 seconds, with 22.25 MiB of encoded resource bodies observed one second later. Network speed, caching, other GPU work and the optional suit can change these numbers substantially. The WebGPU shoreline uses screen-space reflections near the water. Offscreen scenery, window interiors, pedestrians and vehicles remain approximations. The WebGL lens effects and local pilot reflection probe differ from the WebGPU materials.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), City of Seattle, USGS 3DEP and USDA NAIP. See the [source ledger](../data/SOURCES.md) and [asset inventory](asset-library/README.md).
