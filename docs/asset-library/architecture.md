# Seattle street architecture and lighting

Open **M → Start from** to fly along Ballard Avenue, NW Market Street at 22nd Avenue NW or Fifth Avenue. Choose **Y** to inspect the scene without the instruments. The [browser inspection](../realism.md) captures those three views with a fresh profile and the local pilot disabled.

## Walls, roofs and window bays

The [district builder](../../src/buildings.ts) uses the existing geographic outlines and height selection. It fits whole window bays between corners and whole storeys below each eave. A narrow return receives a solid strip. A continuous plinth fills the gap below the local ground reference on steep streets. Building parts that use the same directed edge get separate render surfaces, recessed 9 mm per duplicate up to 72 mm. The outline used by collision and the damage journal stays in place. Near-coincident partial edges can still intersect.

Curtain wall, residential siding, office stone and masonry have separate layouts. One mask distinguishes glass, solid wall and metal or concrete trim. The renderer samples mortar relief and roughness on exposed masonry. The original 1024 × 1024 maps for [Red Brick 03](https://polyhaven.com/a/red_brick_03) by Rob Tuytel are [CC0](https://polyhaven.com/license). Albedo, OpenGL tangent normal and packed occlusion, roughness and metalness together add 1,812,664 source bytes. The other walls share the existing Concrete Floor 02 albedo. See the [manifest](manifest.json) for hashes.

[Roof geometry](roofscape.md) adds pitched roofs, fascia, occasional chimneys and stepped parapets. The default geographic data yielded 22,147 pitched roofs and 316 stepped parapets in this pass. They are estimated architectural forms. The shops, business names, lighting patterns, paint and interior furnishings are fictional. The model does not identify real businesses or map individual apartments.

## Glass and light

- At close range, rays intersect simple rooms behind the upper windows. Displays use a recessed view of an interior texture behind fixed door hardware, framing and signs. Objects behind the glass have no physical collision or walkable rooms.
- A 4096 × 4096 field covers 12,288 m of the rotated city grid. Its channels hold roof height, base elevation and material class. Realistic and Ultra sample that field along a reflected ray for nearby buildings and use the sunset panorama for open sky. These are approximate reflections. They omit individual moving actors and fine trim.
- Warm and cool displays illuminate the approach to the door. A moving 240 m square texture also marks foundation shadows and the paved zone between a shop and the sidewalk. It moves in 30 m increments, with a continuous fade between 73 and 100 m from the eye. Windows, doors and signs share the host building’s damage range. A strike removes the display light with the exterior. A repair restores both.
- The [traffic routes](../../src/shopTraffic.ts) use existing road profiles. Three circuits add 44 moving cars, 75 parked cars and 215 pedestrian routes across selected blocks. Instance counts depend on camera position. Walkers turn at obstructions and stay on their sidewalk segment. Steep or obstructed façades may have no storefronts.
- The [boot jets](../../src/thrusters.ts) track the two animated nozzles independently. Output responds to flight load, boost, altitude and immersion. Near the ground, the glow follows terrain and pavement within five metres of the nozzles. Elevated rooftops and over-water bridge decks are outside the ground projection. The compatible pilot model remains local.

## Verification

The [realism test](../../tests/realism.py) records the renderer, 13 views and timed frames. It probes local warm and cool light 94 cm outside the glass and fires a real simulation projectile at a Ballard shop. In the 24 December WebGPU run, the selected panel measured 175 before impact, 0 after impact and 175 after repair. These texture channel values range from 0 to 494. The test does not measure illuminance in lux.

The following measurements are short browser frame samples from Chromium 145 on the Apple M5 Pro. They use Realistic quality at 1440 × 900 without the private character and exclude initial load and frame capture.

| Start | WebGPU FPS | p95 frame interval | Display panels within 36 m |
| --- | ---: | ---: | ---: |
| Ballard Avenue | 120.0 | 10.2 ms | 28 |
| Fifth Avenue | 79.1 | 16.9 ms | 57 |
| Market Street | 119.8 | 10.4 ms | 39 |

For regression checks, run `npm test` and the [browser inspection commands](../realism.md#repeat-the-checks). Review the frames at full size for reflections, corner alignment, visible contact and light spill. The numerical checks cover selected locations and cannot establish a photographic match for the whole city.
