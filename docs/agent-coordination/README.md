# Seattle Center production log

**Local checkpoint · 2026-12-24 · `feat/photorealistic-seattle-center`**

Use the [vertical slice guide](../vertical-slice.md) for play and the [performance report](../performance/README.md) for device, browser and capture results. This log records ownership and remaining integration checks since baseline `d8afd1f`. Keep the branch local until the owner requests a push.

## Token usage and API cost

The December 24–25, 2026 build used GPT-6.3 Astra. The cost estimate covers about 23 hours and 25 minutes, from 22:13 to 21:38 UTC the following day. The local logs for that period identify 33 distinct workers and five sessions for the lead, including continuations.

The flight trailer credits 45 AI agents. Eleven more workers joined after the accounting period, bringing the total to 44 workers and one lead. A worker counts once across follow-up tasks. The five lead sessions count as one lead.

The estimate uses [OpenAI’s standard API prices](https://developers.openai.com/api/docs/pricing/) for requests with up to 272,000 input tokens. All 10,637 recorded usage increments fell within that tier.

| Token category | Tokens | USD per million | Estimated USD |
| --- | ---: | ---: | ---: |
| Uncached input | 19,985,011 | $8.00 | $159.88 |
| Cached input | 1,464,849,351 | $0.40 | $585.94 |
| Output including reasoning | 3,388,086 | $40.00 | $135.52 |
| **Total** | **1,488,222,448** | | **$881.34** |

The calculation sums new usage across the lead and worker sessions, excluding duplicate updates and inherited totals from earlier sessions. Cached input accounts for 98.65% of all input tokens. Actual charges depend on the account plan. The estimate covers model tokens only and excludes tools, hosting and other services.

## Direction and shared contracts

The benchmark route runs from Seattle Center down Broad Street to Elliott Bay. Match the reference photographs with a dry amber sunset, warm cloud edges, cooler shadows and optional marine mist. Compare the Needle and downtown silhouettes, canopy, window lighting and street life from the same camera positions.

- **World.** One unit represents one meter. Positive Y points up. The pilot center sits 1.02 m above the soles. Terrain, supporting pavement triangles, building roofs and static landmark meshes can each determine foot height. Verify visible contact and camera clearance independently.
- **Pilot.** The owner supplies the DeltaPilot GLB separately. A linked local export loads automatically on loopback Vite. Manual selection lasts until refresh. Without a pack, movement and cameras remain available with no visible character. Keep source media and captures outside Git. The [hosting guide](../firebase-hosting.md) covers the separate public edition and its verified inventory.
- **Rendering.** WebGL 2 is the default. `?renderer=webgpu` requests the native renderer and can fall back to WebGL 2. The renderers share world geometry and collision data. Check the active backend before comparing lighting, pavement, water or particle effects.

## Assignments and integration

The four slots below cover successive passes. TypeScript module names refer to the `src/` directory. The lead reviews changes to shared files and runs the combined game.

| Owner | Assigned files and dependencies | Delivered work | Acceptance and remaining checks |
| --- | --- | --- | --- |
| Integration lead (`root`) | `main.ts`, `index.html`, `localSuit.ts`, `suitMotion.ts`, `vite.config.mjs`, renderer entry points and integration tests. Depends on the private rig, city scene and input handlers. | Automatic and manual character loading from a private GLB, motion mixer, HUD, viewpoints, WebGL 2 and opt-in WebGPU integration. | Exercise linked, manual and absent-pack startup, both views, pilot controls, sustained flight and graphics presets. Verify each renderer's output and release contents. |
| District architecture and collision (`belltown`) | `belltown.ts`, `campus-roofs.ts`, `campus-stadium.ts`, `sidewalkContact.ts`, `structure.ts`, `trafficCamera.ts`, `shoulderJets.ts` and `damage.ts`. Depends on street and building geometry, animation markers and hit tests. | Belltown profiles, hall roofs, stadium construction, early Needle glazing, pavement support, roof contacts, camera clearance around cars and paired shoulder jets. | Check launcher targeting and swept impacts against the nearest solid surface. Recheck touching down under sustained thrust and inspecting near parked vehicles. |
| Vegetation, pedestrians and flight controls (`natural_foliage`) | `vegetation*.ts`, `envelope.ts`, `roofscape.ts`, initial `distantStreets.ts`, `urbanWalkers.ts`, `flightToggle.ts`, `tools/blender/local_preview.py` and `tools/asset-pipeline/check-local.mjs`. Flight mode depends on player velocity and surface height. | Mature tree crowns, roof fixtures, outlying street coverage, varied walking pairs and offline DeltaPilot validation. | Check flight toggle, hover, normal and heavy landing against ground and rooftop support. Recheck body and camera clearance after a new export. |
| Skyline, waterfront, vehicles and pilot QA (`skyline_art`) | `towers.ts`, `waterfront.ts`, `urbanVehicles.ts`, `steelHands.ts`, `tests/local_suit.py`, synthetic wrist and mixer tests. Depends on mapped footprints, survey estimates, shared traffic meshes and named joints. | Six additional downtown towers, animated Great Wheel and Pier 57, revised sedan and SUV, articulated helmet hands, paired palm origins and opt-in browser QA. | Inspect wrist readability and beam alignment in both cameras. Recheck the 19 motion previews, boot clearance, reload while previewing and invalid-file recovery on the integrated game. |

### Launch performance

The skyline pass (`street_lod`) packed district meshes and checked damage and restoration. The street pass (`road_detail`) reused shoreline classifications and compacted sidewalk reservations. The rendering pass (`lens_qa`) restricted terrain and material draws to the camera frustum while retaining off-camera shadow casters. The integration lead batched ground shadow paths, built the title and shader preparation sequence, and compared the integrated game with `8c0d3f1` on both renderers. See [startup and the first frame](../performance/README.md#startup-and-the-first-frame).

### Seattle building finishes

The geography pass (`road_detail`) matched OpenStreetMap wall tags to source outlines. The roof pass (`street_lod`) sampled aerial color inside those outlines. The material pass (`lens_qa`) added siding, panel and masonry detail to the existing window layouts. The integration lead added Seattle masonry matches, the Ballard street sections, three photographed surfaces and the shared WebGPU and WebGL tint logic. See the [street inspection and coverage](../asset-library/architecture.md#building-finishes).

Both renderers passed the 13-view inspection. On Ballard Avenue a projectile disabled the display lights and repair restored them. The [local map check](../../tests/local_maps.py) also verifies that replacement central outlines cannot pick up unrelated finishes from the bundled index.

## District checks and limitations

| Area | Evidence and follow-up |
| --- | --- |
| Geography | [Local archive comparisons and controls](../geographic-controls.md) cover the 2020 MBTiles and 2023 building ZIP. The defaults retain the 2026 SDOT streets and 2025 OSM building outlines. Twelve of sixteen horizontal checks fell within 3 m. John Street, Second Avenue, Elliott Avenue and Alaskan Way still need closer checks. |
| Architecture | [Seattle Center](../asset-library/campus.md) includes the survey-informed Needle frame, pavilion, crown and walkable terrace. [Belltown](../asset-library/belltown.md), [KOMO Plaza](../asset-library/plaza.md), [downtown](../asset-library/skyline.md) and [Pier 57](../asset-library/waterfront.md) use custom geometry. Compare the exterior profiles with the documented references. Detailed trim, moving gondolas and many interiors lack collision geometry. |
| Street life | Check [curbs and ramps](../asset-library/streets.md), [vehicles](../asset-library/commuter-cars.md), [walkers](../asset-library/pedestrians.md) and [canopy](../vegetation/README.md) from the Broad Street crossing and low pass. Cars and walkers follow predefined routes. [Distant pavement](../asset-library/distant-streets.md) uses terrain shading and adds no raised curbs. |
| Contact and damage | [Static landmarks](../asset-library/landmark-collision.md) shield other buildings and remain protected. The separate building simulation supports local damage, failure, rubble persistence and repair. [Roof contact tests](../../tests/roof-contact.test.mjs) cover raised mechanical equipment, camera obstruction and removal with its damaged host. |
| Lighting and motion | Review the native material conversions, street and tire particles, bay traffic and railway scenery as integration proceeds. Verify the Needle approach, waterfront dive, resurfacing, high-altitude view and uninterrupted district flight. Record measurements against a specific revision and preset. |

## Verification handoff

1. Run `npm test` and `npm run build`. The synthetic [motion](../../tests/suitMotion.test.mjs) and [gauntlet](../../tests/steelHands.test.mjs) tests work without a private model. They exercise pose blending, event priority, individual fingers, recoil and camera-local palm positions.
2. Follow the [private export checks](../../tools/asset-pipeline/README.md) before browser testing. The current export reports 38 joints, ten finger bones, two launcher markers and 19 motions. Review the 26 validator warnings, especially normal mapping and parent transforms.
3. With Vite running on loopback, run `python3 tests/browser.py`, `python3 tests/local_suit.py` and `python3 tests/local_suit.py --manual`. The last two need the owner's GLB and check that a stale saved preference cannot block loading and that a failed replacement leaves the pilot intact. Save private captures only in ignored development storage.
4. Review the [public asset inventory and notices](../asset-library/README.md). Check production output for private files. The filtered street source and the optional map importer's dependency notices still need distribution review.

### Integration results · dusk lighting

- The clean export of `801be57` passed 128 Node tests, the production build and the public WebGL 2 and WebGPU browser suites. The WebGPU run verified native flight, the camera switch, explicit renderer changes and automatic fallback. The production output check found 25 public assets and 14 dependency notices. No private pilot file shipped.
- On the linked development build both renderers passed inspection, the helmet view, assisted takeoff and landing, all 19 motion previews, firing, walking and recovery after a failed replacement. Across four Broad Street samples per renderer the lowest measured boot vertex was 0.61 mm below the support surface in WebGL 2 and 0.45 mm below in WebGPU. Retest after each artist export.
- WebGL 2 uses nearby building and sky reflections on Balanced and higher. The native renderer approximates sky reflections analytically. Both use local streetlight positions. The [matched views and timings](../performance/README.md) cover the flight corridor, water transition, crown and impact. The high resolution crown view and rapid street approaches remain below target.
- Blender's local Cycles preview used Metal. Keep the source, renders and standalone flight demo private. The referenced attribution file was absent from the supplied export directory.

### Integration results · Interbay and Ballard

- The geographic pass extended the pinned street and building sources, stitched the 30 central street contacts and carried the same vehicle fleet along 15th Avenue. The terrain pass added wind-driven grass and the Interbay playing fields. The bridge pass covered collision, reflections, gates and low flight through the locks. The final scene also includes Ballard Commons.
- The shared [flight area](../../src/flightArea.ts) drives the chart, outward speed limit, weather and HUD turn cue. The updated coastline drives map fill, aircraft and water contact, the terrain mask and seawalls. All seven ferry paths clear the revised shoreline. The [route guide](../north-geography.md) records the geographic limits and reproduction steps.
- Native fog inspection found a second tint applied to vehicle windows after atmospheric attenuation. Moving that tint and the local light bounce before fog eliminated dark window silhouettes in the northbound view. Check the edge screenshots again after any change to the Three.js node materials.
- The final runtime checkpoint passed 145 Node tests and the production build. [Route testing](../../tests/north_flight.py) covers the new starts, keyboard flight and retreat from both limits. [Local map testing](../../tests/local_maps.py) verifies central replacement, retention of northern buildings and restoration against the original files. The [realism report](../realism.md) records the GPU checks.

### Integration results · street cleanup

- Three specialists built the basket and landing response, the four litter meshes, and the pickup trucks and their camera clearances. The lead integrated placement, rendering, pickup and disposal, hand poses, map starts and helmet cues. The [street guide](../asset-library/streets.md#baskets-and-litter) records asset counts and simulation limits.
- [Browser testing](../../tests/cleanup.py) covers four throws at the bench, a return visit and a second set beside the truck. At the bus stop, two pieces require a short walk. A follow-up pass added a distance cue for these last few steps.
- In Chromium 145 on the Apple M5 Pro at 1440 × 900 on Realistic, a 240-frame sample during pickup and disposal averaged 77.6 FPS in WebGPU with the linked pilot. WebGL 2 without the pilot averaged 86.5 FPS. Both samples had a 16.8 ms 95th percentile frame time. These are measurements at the bench. The public archive excludes the local pilot and its captures.

### Street rendering and fast flight · 25 December 2026

| Owner | Deliverables and dependencies | Integration and acceptance |
| --- | --- | --- |
| Storefront artist | Blender Cycles generator, eight original room views, storefront atlas and manifest. Uses existing shop UVs. | Integrated. Inspected Broad Street, Fifth Avenue and Ballard. The 146,074-byte WebP supplies recessed views behind glass. Shops remain exterior scenery. |
| Foliage artist | Street maple and conifer meshes, foliage atlas, bark and filtered stem positions. | Integrated. Checked close trunks, branches and crowns on both APIs. The closest meshes start on Balanced. WebGPU lacks the WebGL wind deformation. |
| Flight effects engineer | Shared velocity and shutter calculation, WebGL optics, native WebGPU blur and tests. | Integrated. Checked the clear center and moving periphery at a frozen pose, plus braking, helmet and motion settings in flight. |
| Integration lead | Walking camera, trunk and shop clearance, curb light response, loading, district culling, terrain LOD and both reflection paths. | Integrated. Verified camera transitions and cleared a trunk through an awning. The [paired flight report](../performance/fast-flight.md) records frame pacing, including the HiDPI limit. |

### High-resolution flight and local launch edit · 25 December 2026

| Owner | Scope and dependencies | Review and integration |
| --- | --- | --- |
| Traffic engineer | `urbanTraffic.ts`, `trafficView.ts` and tests. Uses camera matrices, existing fleet prototypes and collision poses. | Integrated. Tests cover both clip conventions, partial uploads, offscreen headlights, sheared bounds and recovery from interrupted draws. |
| Optics engineer | `optics.ts` and shutter tests. Requires the opaque WebGL 2 canvas. | Integrated. Verified the full-resolution resolve, Ultra bloom and blur in Chromium. |
| Facade engineer | `nativeFacades.ts` and prototype WebGL changes. Uses the existing skyline atlas and sky texture. | Integrated the native zero-weight branches. Kept the original WebGL shader after full-flight profiling. |
| Integration lead | Terrain order, native paving, paired and live browser tests, matched images, video capture and sound edit. | Integrated. [Measurements](../performance/retina-flight.md) include the remaining frame pacing limits. The 1080p edit, private pilot and supplied audio stay outside the public build and Git. |

## Firebase launch · December 25, 2026

The integration lead owns `firebase.json`, the release scripts, browser media loader and [deployment checks](../firebase-hosting.md). The live site uses the dedicated Spark project and the separate DeltaPilot and film pack. The lead verified the hosted title, credits, trailer and gameplay, then resolved the slow-connection audio issue in `61e1710`. Monitor Hosting transfer before a public promotion. The branch and source media remain local.

## Ultra opening and Seattle flight trailer · December 25, 2026

| Owner | Files and dependencies | Result and remaining limits |
| --- | --- | --- |
| Opening engineer | `arrival.ts`, `approachFilm.ts`, `audioSession.ts`, `cinema.ts` and `tests/opening.py`. Uses the GPU completion signal from the main loop. | Integrated in `86939f1`. Holding the first frame on WebGL 2 and WebGPU kept the sound, film and instruments off. Tested two recording lengths, skipped launches, reduced motion and a delayed recording fallback. |
| Action camera engineer | Local capture scripts for the palm shot and the over-the-shoulder strike. Uses the current rig and game weapons. | Integrated into the trailer. Verified palm alignment, glass and wall damage, visible impacts and flight exit in the browser render. The observer camera only runs during capture. |
| Audio editor | Local mix script using the two supplied recordings and the game weapons bank. | Integrated at frames 309 and 512. The stereo mix measures −14.0 LUFS integrated. The web copy retains the audio stream from the master. |
| Integration lead | `main.ts`, title UI, session settings, capture routes, typography, export, hosted inventory and validation. | Integrated in `86939f1` and `af28af6`. Checked all 13 shots and the closing title against the updated game name. [Release checks](../firebase-hosting.md) cover the separate hosted edition. Public promotion remains with the owner. |

The integration lead also created the flight emblem and [link image](https://emerald-city-flight-a79d46.web.app/emerald-city-seattle.jpg) in `97a8f97`. Static files come from `public/`. The release validator compares the files to the reviewed originals. Chromium checked the live metadata with page scripts disabled.
