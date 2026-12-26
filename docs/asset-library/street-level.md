# Seattle at walking height

[Watch the 36-second suit flight](../../public/emerald-city.mp4) or [run the game locally](../../README.md#run-locally). Open **M**, choose a starting view and select **Go there**. Press **Y** for the same unobstructed camera used in these pictures. Press **Y** again to bring back the controls.

## From the shop door to the curb

Each pair shows the same camera position and heading in Chromium on Apple WebGPU. The left column shows the earlier finish. The right column shows the updated game. Time moves independently in both captures, so individual pedestrians and cars can change position.

| Before | After |
| --- | --- |
| ![Flat glazing along the bookshop](street-level/planting-before.jpg) | ![Recessed door with ribbed lanterns and a timber window box](street-level/planting.jpg) |
| ![A sliver of ground exposed through the Science Center plaza](street-level/plaza-before.jpg) | ![Continuous concrete paving and a stepped stone base under the brick wall](street-level/plaza.jpg) |
| ![Fifth Avenue sidewalk and road](street-level/asphalt-before.jpg) | ![Worn curb, cut concrete joints and wheel tracks beside the yellow lines](street-level/asphalt.jpg) |
| ![Seattle Center lawn](street-level/grass-before.jpg) | ![Broken cover, dry straw and folded grass blades at Seattle Center](street-level/grass.jpg) |

The paving follows the underlying elevation triangles at the Science Center, Armory and arena. That keeps the plaza surface 14 cm above the terrain across changes in grade. The three meshes use 706 triangles in total, down from 2,668. The street and terrain shaders share the same concrete and asphalt finish. Grass placement excludes paved approaches to retail displays.

## Looking up

| Before | After |
| --- | --- |
| ![Upper floors in Ballard](street-level/ballard-close-before.jpg) | ![Projected sills, frames and Juliet railings on the same windows](street-level/ballard-close.jpg) |
| ![Fifth Avenue looking north](street-level/fifth-avenue-before.jpg) | ![Deeper storefronts, stepped courses and window reveals on Fifth Avenue](street-level/fifth-avenue.jpg) |
| ![Smith Tower before the crown detail pass](street-level/smith-before.jpg) | ![Masonry ribs, belt courses and openings around Smith Tower](street-level/smith.jpg) |
| ![Space Needle facing the Sound](street-level/needle-before.jpg) | ![Warmer air over the Sound with cooler shadows below the Needle](street-level/needle.jpg) |

Nearby window frames use the original wall coordinates, so the physical trim follows the same bays as the interior textures. The game streams these meshes in batches within 48 m on Balanced, 85 m on Realistic and 120 m on Ultra. It keeps the longest architectural lines visible farther away and shortens the range during fast flight. Performance mode omits the extra trim. When a wall breaks, its trim and plantings disappear with it. Restoring the building restores those details.

## North of downtown

| Before | After |
| --- | --- |
| ![Earlier retail block at the library](street-level/library-before.jpg) | ![Ballard Library with a timber roof edge and curved glass](street-level/library.jpg) |
| ![Flat commercial building beside the driving range](street-level/golf-before.jpg) | ![Two decks of hitting bays overlooking the greens](street-level/golf.jpg) |
| ![Shop windows at the soccer field](street-level/pitch-before.jpg) | ![Seating and press box behind the touchline at Interbay Stadium](street-level/pitch.jpg) |

Start at **Ballard Library**, **Interbay Golf Center** or **Interbay Stadium**. The [library](ballard-historic.md) has a landable curved roof. The [sports buildings](interbay.md) keep their original solid collision volumes, so the visible seating rows and hitting bays are exterior detail. The project uses mapped outlines with modeled finishes. Window details, plants, pavement wear and individual interiors are estimates.

## Repeat the checks

Run the game with Vite, install Playwright for Python and run these commands from the repository root.

```sh
python3 tests/realism.py http://127.0.0.1:5173/ --renderer webgpu --output test-results/inspection-gpu
python3 tests/realism.py http://127.0.0.1:5173/ --renderer webgl --output test-results/inspection-gl
python3 tests/street_targets.py http://127.0.0.1:5173/
python3 tests/fast_flight.py http://127.0.0.1:5173/ --webgpu
```

The inspection writes an HTML gallery and a JSON report. Check the camera views alongside the contact and particle readings. The high-speed test needs a linked local pilot. On an Apple M5 Pro in Chromium at 1440 × 900 on Realistic, the 371.5 m/s Needle flyby gave the following results.

| Renderer | Pass | Average FPS | 95th percentile frame | Longest frame |
| --- | --- | ---: | ---: | ---: |
| WebGPU | First | 94.3 | 13.2 ms | 62.5 ms |
| WebGPU | Repeat | 96.2 | 12.6 ms | 14.4 ms |
| WebGL 2 | First | 70.8 | 17.3 ms | 20.6 ms |
| WebGL 2 | Repeat | 71.2 | 16.8 ms | 20.0 ms |

The first WebGPU pass had one frame longer than 50 ms. These timings describe that route and preset. Street density, resolution, weather and hardware all affect frame times.

The wider inspection checked 42 viewpoints on each renderer at the same resolution on Realistic. All 25 WebGPU checks and 22 WebGL checks passed. The slowest sampled view on both was Fifth Avenue, with 76.0 FPS on WebGPU and 48.2 FPS on WebGL. These are short measurements in a hardware-accelerated browser. The visual comparisons above use Ultra.
