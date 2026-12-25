# High-resolution flight · 25 December 2026

WebGL 2 spent less time shading ground hidden under the city. At 2880 × 1800 the first Ultra flyby improved from 28.9 to 32.0 FPS. **60 FPS at that resolution remains an open target.** Frame pacing depends on other GPU activity on the Mac.

## Live flight

Chromium 145.0.7632.6, Apple M5 Pro, Metal, 1440 × 900 viewport, device scale factor 2, linked DeltaPilot, sunset, HUD and camera motion enabled. These are intervals between browser animation callbacks with Shift + W held through the Needle approach, followed by braking. Top speed reached 371.5 m/s. Each row gives the first flight followed by the repeat.

| API and preset | Drawing buffer | Before FPS | After FPS | After p95 ms | After worst ms |
| --- | --- | --- | --- | --- | --- |
| WebGL 2 Realistic | 1944 × 1215 | 30.1 / 16.5 | 59.2 / 59.5 | 19.0 / 19.3 | 21.9 / 19.9 |
| WebGL 2 Ultra | 2880 × 1800 | 28.9 / 29.0 | 32.0 / 32.3 | 33.7 / 33.5 | 37.0 / 34.7 |
| WebGPU Realistic | 1944 × 1215 | 76.9 / 77.9 | 32.7 / 34.3 | 45.4 / 45.0 | 53.0 / 50.6 |
| WebGPU Realistic, reversed run order | 1944 × 1215 | 51.3 / 50.0 | 78.6 / 71.3 | 15.0 / 16.7 | 22.8 / 26.3 |
| WebGPU Ultra | 2880 × 1800 | 21.8 / 33.1 | 47.6 / 47.9 | 24.7 / 23.7 | 45.2 / 26.3 |

The machine was shared. The large swings between sessions, particularly on WebGPU, make single-run differences unreliable as estimates of the speedup. No WebGL shaders compiled during these passes. The checks also exercised street framing, first-person aim, blur onset and recovery, disabling camera motion, and GL error state.

## Four-kilometer run

The longer test starts at 430 m elevation and reaches 373.5 m/s. These follow-up runs used Realistic at 1944 × 1215. The high route submits less nearby geometry than the Needle approach.

| Run | Average FPS | p95 ms | Worst ms | Frames over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| WebGL 2, concurrent browser work | 35.8 | 51.2 | 101.6 | 22 |
| WebGL 2, started with no other headless Chromium processes | 55.8 | 24.6 | 36.4 | 0 |
| WebGPU, shared development server | 102.8 | 19.5 | 29.6 | 0 |

The WebGPU run included concurrent workspace edits. A reload of the shared dev server interrupted the WebGL test, so both complete WebGL runs used the isolated build. Other browsers could still start during a flight. These results show why a single average cannot guarantee smooth play.

## Matched simulation steps

To isolate rendering work, the paired test runs both versions in one browser, alternating which page goes first for ten blocks of twelve ticks. Each tick advances the same physics interval, animation and shutter. Each block ends with a GPU synchronization. Separate frames at hover, acceleration, two points above Mach 1 and braking are compared in memory outside the timings. This is a throughput measurement. It excludes browser presentation and HUD compositing.

| API and preset | Mean before → after, ms/frame | Median change per paired block | Most pixels differing by more than 2/255 in any RGB channel, per image |
| --- | --- | --- | --- |
| WebGL 2 Realistic | 16.38 → 14.22 | −14.7% | 35 of 2,361,960 |
| WebGL 2 Ultra | 58.72 → 44.61 | −18.8% | 2 of 5,184,000 |
| WebGPU Realistic | 9.89 → 9.84 | −0.7% | 37 of 2,361,960 |

An earlier matched Ultra pass took 38.89 → 33.92 ms/frame, with a median change of −12.9%. The WebGL gains persisted across loads. The WebGPU timing difference is within run-to-run variation. Small pixel differences occurred between independently loaded scenes. In the same frozen WebGL scene, deferring terrain alone changed zero pixels in both the aerial and sidewalk comparisons.

## What changed

- WebGL draws opaque buildings before the 3DEP tiles. The depth test rejects hidden street shading. A full-size RGB8 render target receives the canvas resolve directly for Mach blur and Ultra bloom. The pilot mask and all seven blur taps stay intact.
- Both APIs cull individual traffic and pedestrian instances against the view frustum during the draw. The simulation and headlights retain the complete fleet. A Broad Street geometry check reduced submitted traffic triangles from 579,448 to 137,544. The WebGL update ranges cover the visible prefix. Native buffers can still upload their entire capacity.
- WebGPU skips reflection and asphalt work where the existing blends have zero weight. It retains the original depth order. The analogous WebGL shader experiment slowed one combined run and was dropped.
- Resolution scales, shadow maps, draw distances, MSAA, textures and existing flight LOD thresholds are unchanged. No automatic quality downgrade was added.

## Reproduce

Serve two isolated copies on loopback with the same local pilot. The measurements used `57d3d8e` on 5186 and that snapshot with the changes from `437d3a3`, `a714609` and `4cc349e` on 5187. This holds the opening sequence constant while contributors work in parallel. Use the tests from `c50a2de` or later. The paired test depends on Playwright, Pillow, NumPy, the current Vite transform and the Three r180 animation clock. Live measurements use a fresh browser profile per API and build.

```sh
python3 tests/fast_flight.py http://127.0.0.1:5187/ --retina --long
python3 tests/fast_flight.py http://127.0.0.1:5187/ --retina --ultra
python3 tests/fast_flight.py http://127.0.0.1:5187/ --retina --webgpu --ultra
python3 tests/paired_flight.py 5186 5187
python3 tests/paired_flight.py 5186 5187 --ultra
python3 tests/paired_flight.py 5186 5187 --webgpu
```
