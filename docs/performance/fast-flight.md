# Street detail and fast flight · 25 December 2026

On the first Realistic pass by the Needle, WebGL 2 added 24 shader programs during flight in the earlier build. The updated game added zero. At 1440 × 900, the worst interval above 350 m/s fell from 269.2 to 32.3 ms. WebGPU had the best frame pacing in this sample.

## First pass above 350 m/s

| API and drawing buffer | Earlier FPS | Updated FPS | Earlier worst interval | Updated worst interval |
| --- | ---: | ---: | ---: | ---: |
| WebGL 2 · 1440 × 900 | 34.5 | 53.3 | 269.2 ms | 32.3 ms |
| WebGL 2 · 1944 × 1215 | 46.6 | 41.5 | 221.4 ms | 34.1 ms |
| WebGPU · 1440 × 900 | 83.8 | 85.7 | 22.8 ms | 16.8 ms |

## Full acceleration, flyby and braking

Intervals include the slower parts of the pass. Each cell gives the earlier measurement followed by the updated measurement.

| API and run | Mean FPS | p95 interval in ms | Worst interval in ms | Frames over 50 ms | Mean triangles per frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGL 2 · first | 35.4 → 50.4 | 100.6 → 30.7 | 269.2 → 38.4 | 6 → 0 | 3.62M → 2.50M |
| WebGL 2 · repeat | 36.9 → 64.5 | 36.1 → 19.6 | 38.2 → 27.1 | 0 → 0 | 3.73M → 2.44M |
| WebGL 2 · HiDPI first | 47.5 → 41.9 | 24.4 → 29.3 | 221.4 → 34.1 | 6 → 0 | 3.53M → 2.51M |
| WebGL 2 · HiDPI repeat | 50.2 → 47.9 | 23.0 → 26.0 | 24.9 → 32.0 | 0 → 0 | 3.57M → 2.50M |
| WebGPU · first | 83.0 → 83.9 | 16.0 → 15.0 | 31.1 → 21.6 | 0 → 0 | 3.09M → 2.31M |
| WebGPU · repeat | 71.6 → 80.6 | 17.7 → 15.3 | 19.6 → 16.6 | 0 → 0 | 3.10M → 2.31M |
| WebGL 2 · 4 km crossing | 53.7 → 89.2 | 32.3 → 17.6 | 38.6 → 21.9 | 0 → 0 | 1.90M → 1.22M |

These are single paired runs on a shared Mac. Other GPU activity varied. In a separate 1440 × 900 development pass, first-flight WebGL 2 averaged 61.5 → 54.6 FPS while the worst frame went from 202.8 to 26.5 ms. A separate HiDPI run still had one 88.2 ms frame. The consistent improvement was eliminating the shader builds and reducing the worst first-pass stalls. Average FPS varied, and HiDPI WebGL 2 remains below 60 FPS. Test larger displays and low flight through busy intersections separately.

## Reproduction

Use Chromium 145.0.7632.6 on Apple M5 Pro with Metal, a fresh Playwright profile per API, a 1440 × 900 viewport, Realistic, sunset, HUD and the same linked pilot. Compare the source of `17848f8` with `c239909` on separate local Vite ports. The earlier server used the same local asset directory. These revisions also differ in street lighting, sound, traffic and storefronts. All captures stay local.

```sh
python3 tests/fast_flight.py http://127.0.0.1:5173/ --long
python3 tests/fast_flight.py http://127.0.0.1:5173/ --retina
python3 tests/fast_flight.py http://127.0.0.1:5173/ --webgpu
```

Point the same script at the earlier server with `--reference`. The script activates audio before timing because the QA launch skips Play. It allows 1.15 s to settle, holds Shift + W from **Needle flyby** through grid z = 0, then holds B until stopped. It records elapsed time between browser animation callbacks and renderer counters. The first pass reached 371.5 m/s. The longer run starts at x = 75, y = 430, z = −1600, flies level to z = 2400 and reached 373.5 m/s. The script also checks walking composition, helmet aim, blur onset and recovery, and camera motion off.

## Rendering decisions

- Prepare the WebGL mirror target with the scene lights and finish deferred program setup behind the loading screen. Allocate instance colors before compiling. This avoids changing shader variants on the first wake or first water reflection.
- Pack building trim in thirds of a district along each axis and shops in quarters. Use measured group bounds for culling. Full building shells and crowns retain their previous range. Damage and repairs use the same vertex spans.
- Above 140 m/s, use a coarser distant terrain mesh and shorter trim and storefront ranges. Below 85 m/s, restore full detail immediately, including after a hard stop. The different thresholds prevent flicker around a single speed. The rendering resolution stays fixed.
- Limit detail in the waterfront mirror and omit small distant districts from the 128-pixel local reflection probe. The pilot, primary camera and collision surfaces retain their detail.
- Both renderers apply the shutter after the scene resolves. The effect follows projected velocity and local sound speed. It tapers near the pilot, visor center and gauntlets. Scenic mode and disabling Camera motion suppress it.
