# Check Seattle at street level

[Space Needle terrace](asset-library/needle-terrace.webp) · [Broad Street low pass](asset-library/broad-webgpu.webp) · [Survey and collision notes](asset-library/campus.md#space-needle-survey-and-browser-views)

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
| `&start=market-street` | Brick corner at NW Market and 22nd | Unchanged |
| `&start=interbay-to-ballard` | Level northbound flight over 15th Avenue | Unchanged |

The renderer badge reports the active backend. The particles row reports its own backend. **P → Settings** can switch rendering APIs by reloading. Use a loopback server or HTTPS for WebGPU. For a static site, run `npm run build` and serve the contents of `dist/` at the origin root. Run `npm run preview` to check the build locally. The loading screen uses an in-game capture. Its status follows module loading and renderer initialization. Textures can continue sharpening after the first frame. No remote rendering service is required.

The static build accepts a compatible local GLB through Settings. The [private pilot](vertical-slice.md) stays outside the build. See [geography and licensing](geographic-controls.md) before distributing the data.

## Read the measurements

- **Frames** reports mean FPS and the 95th percentile of the last 119 frame intervals. The panel skips pauses over half a second. At 60 FPS a frame takes 16.7 ms.
- **Surface** uses the upper pavement triangle where present, then the same road and sidewalk profiles as the terrain shader. Clearance is relative to the ground below the pilot. A rooftop or elevated deck can therefore show a large clearance.
- **Planted feet** and **Rolling tires** show how many supports were checked within 70 m and the largest absolute vertical gap at the sample time. The panel flags shoes from 40 mm and tires from 25 mm. These are project review thresholds. Lifted feet and parked cars are excluded.
- **Particles** shows live, nearby dust, grit and leaves. The next row totals rebounds recorded on those currently visible particles. It can go down when they settle or leave the camera range. Footfalls, tires, touchdowns and low jets supply motion. The 1,536 slots use substeps of at most 1/90 second with drag, wind, gravity and damped impacts. A local tangent plane approximates the nearby slope for the short particle lifetime. Building debris runs in a separate simulation.

## Repeat the checks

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

Chromium 145.0.7632.6 ran on an Apple M5 Pro with hardware acceleration. At 1440 × 900, the Realistic WebGPU run passed 25 checks without console warnings. Thirteen 1.1-second samples recorded p95 frame intervals from 9.9 to 16.9 ms. This measures browser frame delivery. It excludes the private pilot, screenshots, upload time and initial shader compilation.

- The [new street views](asset-library/architecture.md) measured 120.0 FPS on Ballard Avenue, 119.8 FPS at NW Market Street and 79.1 FPS on Fifth Avenue. The Ballard shop lost its light after a strike and recovered it on repair.
- Planted shoes measured 2.3 mm at p95 over 40 samples. Tires measured 3.9 mm over 640 samples. The independent GPU and CPU solvers agreed on 26 snapshots of a 35-particle ring buffer with four rebounds apiece, zero drops and maximum absolute component error 0.0000062.
- On the Seattle Center lawn, 10,315 sampled grass clumps were rooted within 5 cm below the terrain. The traffic check found 52 rolling wheel observations near Interbay and 44 by Ballard Bridge within 160 m of the camera. This verifies motion and rotation. The check for wheel-to-pavement gaps uses Broad Street.
- The [northbound flight](north-geography.md) maintained 139 m elevation with **W** and **Shift** held. The district label changed from Interbay through Salmon Bay to Ballard in 6.30 seconds, averaging about 120 animation frames per second. Fog and return controls worked at both the north and south edges in WebGPU and WebGL 2.
- A separate run with the private pilot at 1440 × 900 sampled 82 FPS in chase view and 79 FPS in helmet view near Seattle Center. The Interbay flight sampled 120 FPS in chase above Salmon Bay and in the helmet over Ballard. These short spot checks use the live panel. View direction and scene complexity changed between samples.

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
