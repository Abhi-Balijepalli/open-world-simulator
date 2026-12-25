# Seattle Center at dusk

The [high-resolution flight report](retina-flight.md) covers Realistic and Ultra, matched-frame comparisons, and browser frame pacing on the M5 Pro.

The [25 December flight comparison](fast-flight.md) measures the new motion blur, building detail and shader preparation at two resolutions. It includes first passes, repeat passes and a four-kilometer crossing.

## Earlier measurements · 24 December 2026

The Realistic preset averaged **71.2 FPS** cruising over Seattle Center on the test Mac. Rapid changes in view still cause long frames. A boosted approach to Broad Street averaged **35.8 FPS**. Use Balanced for headroom on this hardware, especially at street level.

## Startup and the first frame

The [title screen](../asset-library/emerald-dusk.webp) fetched 594,139 bytes of resource bodies in the local static preview before Play, excluding the HTML. The city, renderer and character pack had no requests yet. The seven steps show the current task. They do not estimate time remaining. The first frame waits for the textures, linked pilot if present, Three's asynchronous shader compilation and completion of a real GPU submission.

| Production build at 1440 × 900 | Before | After |
| --- | ---: | ---: |
| WebGPU time until the loading screen disappears | 10.823 s | 4.089 s |
| WebGL 2 time until the loading screen disappears | 10.260 s | 3.520 s |
| WebGPU longest main-thread task at startup | 8.722 s | 1.312 s |
| WebGL 2 longest main-thread task at startup | 8.750 s | 1.361 s |

Medians of three launches per build and API, interleaved in fresh Chromium 145.0.7632.6 processes on the Apple M5 Pro with Metal, Realistic and the default Seattle Center view. Served the previous build (`8c0d3f1`) and this build from separate loopback HTTP servers, without private assets. Used `?manual&autoplay&renderer=webgpu` or `webgl`. Timed from navigation until removal of `#arrival`, including its fade. The old build opened automatically. The new build bypassed the menu for this comparison. Remote transfers, other GPU work and a large local character can extend these times. Later camera, effect and quality changes can still compile new shaders.

The biggest gain came from assembling 64 footprint rings per canvas path before adding them to one fill. The north shadow path took 21 ms versus 6,044 ms in a separate Chromium trace. All channels of the city, north and corridor masks matched pixel for pixel. Districts now write indices and normals directly into typed buffers. Sidewalk generation reuses land and obstacle queries. The renderer skips material groups and terrain tiles outside the current camera.

With the linked pilot, a 5.2 s walk holding **W** from **Broad Street sidewalk** on WebGPU went from 86.9 to 89.0 FPS with 16.7 and 16.8 ms p95 frame intervals respectively. This was one paired development-server run at 1440 × 900. Frame rate varies with traffic and camera direction. Startup improved much more than sustained frame rate.

Run `python3 tests/startup.py http://127.0.0.1:4173/ --webgpu` against the static preview to exercise Play, log the seven stage timings, and verify input and graphics recovery. Omit `--webgpu` to run the default renderer. The browser Performance panel also exposes `emerald:engine` through `emerald:ready`.

## Needle flyby

On the Apple M5 Pro, **WebGPU averaged 80.6 FPS on the first boosted pass** with the linked pilot, HUD and Realistic preset at 1440 × 900. The first WebGL 2 pass had a 200 ms hitch. Both renderers reached 372 m/s, cleared the Needle and came to a hover without damage. These short flights do not measure sustained street performance.

| Renderer | Pass | Mean FPS | p95 interval | Slowest interval |
| --- | --- | ---: | ---: | ---: |
| WebGPU | First chase | 80.6 | 16.8 ms | 18.2 ms |
| WebGPU | Repeat chase | 81.5 | 16.8 ms | 18.2 ms |
| WebGPU | Helmet | 76.7 | 16.8 ms | 18.6 ms |
| WebGL 2 | First chase | 54.3 | 26.3 ms | 199.9 ms |
| WebGL 2 | Repeat chase | 57.5 | 25.0 ms | 25.4 ms |
| WebGL 2 | Helmet | 53.5 | 25.1 ms | 26.5 ms |

Each renderer started in a fresh Chromium 145.0.7632.6 profile with `?qa&start=needle-flyby` and the corresponding renderer query. Let the scene settle for 1.15 seconds after loading, then time animation intervals from **Shift + W** through a complete stop. Keep the starting heading and hold **B** as the pilot crosses `sim.p.z >= 0`. Use the map to return to Needle flyby, repeat, then switch to the helmet for the third run.

## Powered flight over Elliott Bay

The [four-engine flight check](../../tests/vector_flight.py) warms both views with the linked pilot, then times cruise, boost, a right bank and an active stop over open water. Each run reached 372 m/s. These are browser animation intervals on the Apple M5 Pro in Chromium 145.0.7632.6, Realistic at 1280 × 720 with the HUD visible. Each sample covers about 3.3 seconds. The city takes more work to draw at street level. The short flight excludes loading, recording and shader warmup.

| Renderer | Camera | Intervals | Mean FPS | p95 interval | Slowest interval |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGPU | Chase | 393 | 118.8 | 8.7 ms | 16.7 ms |
| WebGPU | Helmet | 397 | 120.0 | 10.0 ms | 10.4 ms |
| WebGL 2 | Chase | 344 | 104.0 | 16.7 ms | 17.0 ms |
| WebGL 2 | Helmet | 341 | 103.1 | 16.7 ms | 18.1 ms |

Run `python3 tests/vector_flight.py http://127.0.0.1:5173/ --webgpu --measure` on loopback Vite with the pilot linked. Omit `--webgpu` for WebGL 2. The test checks socket alignment, steering, the trail, firing, freefall, landing and reset before timing the flight. It saves no character images.

At a level starting altitude of 185 m and 120 physics steps per second, [the flight solver](../../tests/propulsion.test.mjs) stops from 350 m/s in 0.383 seconds over 64.0 m with **B**. Releasing movement without braking takes 0.867 seconds over 138.1 m. At 62 m/s, active braking takes 0.117 seconds over 3.1 m. These are simulated distances after input reaches the controller.

## Tower approach and collapse

The [tower flight check](../../tests/core_beam.py) uses a fresh Chromium 145.0.7632.6 profile on the Apple M5 Pro at 1280 × 720, Realistic, with the local pilot and HUD visible. The test first fires a short helmet shot and repairs the map. It records browser animation intervals from the next charge through five seconds after release in chase view. These are short runs with a stationary aim and warm pipelines. Initial load, capture and video encoding are outside the measurement.

| Renderer | Intervals | Mean FPS | p95 interval | Slowest interval |
| --- | ---: | ---: | ---: | ---: |
| WebGPU | 674 | 104 | 16.7 ms | 41.7 ms |
| WebGL 2 | 562 | 87 | 16.7 ms | 41.8 ms |

From a local Vite checkout, run `python3 tests/core_beam.py http://127.0.0.1:5173/ --webgpu` and repeat without `--webgpu`. The test also checks camera recovery, local damage after a reload and restoration. A fixed-step video export has its own playback rate.

## Matching views

[The capture script](../../tests/visual_flight.py) uses the same absolute camera positions, orientations and 57° vertical field of view at 1440 × 900. The game supplies the scenery, lighting and shadows. The character and HUD are hidden. Traffic, tree movement and water evolve independently. These WebP previews are 960 × 600.

| View | Before · `d8afd1f` | Seattle Center lighting pass |
| --- | --- | --- |
| Seattle Center | ![Earlier Seattle Center](captures/reference-center.webp) | ![Updated Seattle Center](captures/final-center.webp) |
| Broad Street | ![Earlier Broad Street](captures/reference-broad.webp) | ![Updated Broad Street](captures/final-broad.webp) |
| Downtown | ![Earlier Downtown](captures/reference-downtown.webp) | ![Updated Downtown](captures/final-downtown.webp) |
| Elliott Bay | ![Earlier Elliott Bay](captures/reference-bay.webp) | ![Updated Elliott Bay](captures/final-bay.webp) |
| 18 km altitude | ![Earlier 18 km altitude](captures/reference-high.webp) | ![Updated 18 km altitude](captures/final-high.webp) |

Additional views show [Belltown](captures/final-belltown.webp) and [the campus from the northeast](captures/final-overlook.webp). Look for the low sunset band, the variation in lit rooms and the terrain behind the Needle. Repeated roof forms, simplified distant streets and the transition at the edge of the mapped area remain visible. The [geographic checks](../geographic-controls.md) document placement errors separately.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), City of Seattle, USGS 3DEP and USDA NAIP. See the [source records](../../data/SOURCES.md) and [inventory](../asset-library/README.md) for coverage, credits and Poly Haven sky licensing.

## WebGL 2 frame measurements

Chromium 145.0.7632.6 used ANGLE Metal on an Apple M5 Pro with 15 CPU cores, 16 GPU cores and 48 GiB unified memory, running macOS 27.3. The context exposed a 16,384 px texture limit, eight samples and clip control. A hardware WebGPU adapter reported Apple Metal 3. The timing table covers WebGL 2 only.

The December 24 lighting build includes the reflection work in `85484a2`. Later startup, street and native material changes received separate integration checks. Each row samples at least 2.2 s of real animation callbacks after warmup, with no screenshots during sampling. The viewport was 1440 × 900 at device pixel ratio 1. Buffer size changes with preset. Cruise holds **W** from hover. Helmet continues the same flight after **V**. Calls and triangles show the highest renderer counters observed over that interval, including auxiliary passes where counted. Frame times are milliseconds between callbacks.

### Current district with local DeltaPilot

| Scene | Buffer | Intervals | FPS | Median ms | p95 ms | p99 ms | Peak calls | Peak triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Performance hover | 1007 × 630 | 228 | 103.6 | 8.7 | 14.6 | 17.7 | 277 | 2,578,101 |
| Performance cruise | 1007 × 630 | 257 | 117.0 | 8.3 | 9.8 | 13.8 | 277 | 2,581,733 |
| Performance helmet | 1007 × 630 | 263 | 120.4 | 8.3 | 9.2 | 9.4 | 216 | 2,422,579 |
| Balanced hover | 1440 × 900 | 157 | 71.3 | 13.9 | 15.7 | 16.5 | 337 | 2,761,229 |
| Balanced cruise | 1440 × 900 | 158 | 72.0 | 13.9 | 15.6 | 16.1 | 483 | 4,537,199 |
| Balanced helmet | 1440 × 900 | 144 | 66.5 | 15.4 | 17.5 | 18.1 | 436 | 4,403,777 |
| Realistic hover | 1440 × 900 | 140 | 63.3 | 15.7 | 18.7 | 20.0 | 528 | 4,923,624 |
| Realistic cruise | 1440 × 900 | 156 | 71.2 | 13.5 | 17.4 | 18.1 | 662 | 7,011,131 |
| Realistic helmet | 1440 × 900 | 148 | 67.3 | 14.7 | 17.1 | 18.0 | 603 | 6,888,043 |
| Ultra hover | 2160 × 1350 | 83 | 37.6 | 26.4 | 29.1 | 30.0 | 536 | 5,662,372 |
| Ultra without optics | 2160 × 1350 | 88 | 40.1 | 24.9 | 27.6 | 27.8 | 676 | 6,624,474 |
| Ultra cruise | 2160 × 1350 | 83 | 37.7 | 26.4 | 29.2 | 29.9 | 676 | 8,140,188 |
| Ultra helmet | 2160 × 1350 | 76 | 34.6 | 28.6 | 31.9 | 35.7 | 763 | 9,096,510 |
| Realistic bay reflections | 1440 × 900 | 235 | 106.8 | 9.2 | 11.8 | 12.5 | 491 | 3,676,277 |

An earlier full-detail reflection pass gave 27.4 FPS with a 55.6 ms p95 in Ultra cruise. Sharing the district geometry and skipping fine trim in the reflection capture reduced peak submissions from 12,933,286 to 8,140,188 triangles on that pass through the district. The revised run reached 37.7 FPS with a 29.2 ms p95. This is a short comparison on one device.

### Earlier world at `d8afd1f`

The reference used the earlier pilot, a smaller scene and three presets. This comparison captures the cost of the full set of changes. The two builds differ in their content and flight behavior.

| Scene | Buffer | Intervals | FPS | Median ms | p95 ms | p99 ms | Peak calls | Peak triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Performance hover | 1007 × 630 | 267 | 121.0 | 8.3 | 9.2 | 9.8 | 254 | 155,713 |
| Performance cruise | 1007 × 630 | 265 | 120.3 | 8.3 | 9.3 | 10.2 | 254 | 156,966 |
| Performance helmet | 1007 × 630 | 265 | 120.7 | 8.3 | 9.1 | 9.9 | 204 | 148,524 |
| Realistic hover | 1440 × 900 | 276 | 125.3 | 8.2 | 9.3 | 10.3 | 292 | 237,618 |
| Realistic cruise | 1440 × 900 | 277 | 126.0 | 8.1 | 9.4 | 10.4 | 292 | 237,618 |
| Realistic helmet | 1440 × 900 | 274 | 124.5 | 8.1 | 9.3 | 10.1 | 239 | 222,732 |
| Ultra hover | 2160 × 1350 | 264 | 120.0 | 8.3 | 9.4 | 10.3 | 293 | 238,358 |
| Ultra cruise | 2160 × 1350 | 264 | 119.9 | 8.3 | 9.5 | 10.2 | 293 | 238,358 |
| Ultra helmet | 2160 × 1350 | 264 | 120.0 | 8.3 | 9.6 | 9.8 | 239 | 222,732 |

## Route and high density display checks

The following separate keyboard runs included camera transitions, steep descents, roof contact and damage. The impact run used **2** then **Enter** for the wave. **F** toggles flight. After a reload the struck building retained damage and the repair action restored it.

| Passage | Buffer | Intervals | FPS | p95 ms |
| --- | --- | ---: | ---: | ---: |
| Boost from the campus to Broad Street | 1440 × 900 | 80 | 35.8 | 41.6 |
| Toward Elliott Bay with camera switch | 1440 × 900 | 337 | 88.7 | 25.0 |
| Water entry and resurfacing | 1440 × 900 | 192 | 120.0 | 8.4 |
| Impact and debris | 1440 × 900 | 57 | 44.1 | 33.8 |
| Seattle Center | 1944 × 1215 | 90 | 51.7 | 24.4 |
| Broad Street | 1944 × 1215 | 90 | 71.4 | 17.0 |
| Scenic view of the crown | 2880 × 1800 | 90 | 18.2 | 87.3 |
| Scenic skyline | 2880 × 1800 | 90 | 24.3 | 71.5 |
| Scenic crossing | 2880 × 1800 | 90 | 47.2 | 25.9 |
| Scenic street | 2880 × 1800 | 90 | 40.2 | 29.7 |

The 60 FPS gameplay target and the 30 FPS Ultra target remain scene dependent. The most expensive views are the close crown and skyline at full display resolution. A next pass should time the material, reflection and shadow passes individually during camera turns and impacts. See also [terrain timing](terrain.md).

## Storage and memory

| Observation | Earlier world | Lighting pass |
| --- | ---: | ---: |
| Development server resource transfer at startup | 6,584,008 B | 60,886,377 B |
| JS heap after collection at startup | 68,739,586 B | 343,743,417 B |
| JS heap after collection at end | 69,106,261 B | 345,301,549 B |
| Renderer geometry count, start → end | 187 → 213 | 350 → 392 |
| Texture count, start → end | 10 → 11 | 57 → 77 |
| Program count, start → end | 15 → 19 | 99 → 135 |

The development transfer includes the 33,377,884 B private character and exceeds 50 MB with that file. The clean production build of `3416238` occupied 25,221,144 B before compression, up from about 4.8 MB on the earlier world. Production excludes the local model. The inventory verified 25 source assets totaling 23,161,673 B and 14 dependency notices. Vite flagged large JavaScript chunks. Asset totals and build size overlap.

Program and texture counts increased as additional modes loaded. Heap collection measures JavaScript memory only. GPU memory use and stability over long sessions remain unmeasured.

## Reproduce

Use Node 24, Python Playwright and hardware Chromium. Set `CHROMIUM_PATH` to override the bundled browser. Start the [local game](../vertical-slice.md) with the linked pilot to reproduce the current character workload. Use separate runs for captures and timing.

```sh
python3 tests/visual_flight.py --bench-only --output test-results/performance
python3 tests/visual_flight.py --shots-only --output test-results/seattle
python3 tests/local_suit.py
python3 tests/local_suit.py --webgpu
```

Use `--no-pilot` for a scenery-only run. The original revision needs a development hook exposing its simulation to use `--reference`. Keep private model captures in ignored storage. The public comparisons include scenery only.
