# Emerald City — Seattle Flight Simulator

A single-player browser sandbox about powered flight, a changing Seattle and the people who live there. Fly between Seattle Center, Elliott Bay, Interbay and Ballard, switch between an external camera and a helmet view, and see what happens when a fast-moving suit meets a fragile world.

Start with the [Seattle Center vertical slice](docs/vertical-slice.md) for the playable route, [matching screenshots and measurements](docs/performance/README.md) for visual comparisons, and the [phased plan](docs/PLAN.md) for longer-term goals.

[Play the Firebase edition](https://emerald-city-flight-a79d46.web.app/) with DeltaPilot, or choose **Watch trailer** on the title screen. The [hosting guide](docs/firebase-hosting.md) covers the separate release pack, verification and bandwidth.

## Contributing

Use small commits with a reproducible test or flight path. Include the browser, GPU, resolution and frame timings with graphics reports. For location corrections include coordinates, date, source and redistribution terms. Keep generated caches, secrets and third-party character packs out of Git.

Original code and procedural assets are licensed under Apache-2.0. Dependencies retain their own licenses. Record provenance, attribution and redistribution terms before adding any external assets or geographic data. Keep separately licensed datasets distinct from the engine.

## Run locally

Use Node.js 24, npm and a hardware-accelerated desktop browser. WebGL 2 is the default. Select **WebGPU** on the title screen or add `?renderer=webgpu` to the URL. You can also switch from **P → Settings → Graphics tools** during play.

```sh
git clone https://github.com/Abhi-Balijepalli/open-world.git
cd open-world
npm ci
npm run dev
```

Open the URL printed by Vite. Click **Play** or press **Enter**. Seattle starts loading when you launch. Seven steps cover engine startup, graphics, city geometry, street life, textures and the optional pilot, shader compilation and the first frame. If the browser cannot start WebGPU, the game tries WebGL 2.

Each launch starts in **Ultra · Photorealistic**. Use **P → Settings → Graphics this session** to change the preset until the next page load. Sound, camera motion and other preferences persist.

Play preloads the Elliott Bay film and audio silently. The game compiles the scene and postprocessing shaders, draws the first frame and waits for the GPU to finish. Then the opening plays. The bay shot lasts about six seconds and leads into a 10.8-second live flight toward the Space Needle. With a linked pilot the camera circles the suit at sunset and settles into chase view. Without a pilot it follows the skyline. If the film is unavailable the live camera covers the bay crossing. Flight controls and instruments appear when the sequence ends.

Press **Esc** to skip the opening at any point. **Space** also skips the live shot. **P → Replay opening flight** repeats the approach and opening audio, preserving building damage.

**P → Settings → Sound volume** changes the mix. Set it to zero to mute. The browser remembers the setting. The suit, wind and water respond to flight, and the closest three moving vehicles within 65 m pan past the camera. Pausing the game or hiding the tab silences the mix.

Try **Tower approach** in the map menu. Press **1** or **2** and then **Enter** to compare the pulse cannon with the heavier impact wave. Listen for the delay between firing and the sound returning from the wall. Hold **X** to hear the charge build, then release to fire. With a compatible pilot, **J** fires each shoulder launcher in turn. Boost past the Space Needle with **Shift + W** and brake with **B** to see the jets flare as thrust shifts to the palms.

Add `?intro=0` to go straight from Play to flight, or `?autoplay` to skip the title too. Autoplay can require a keypress or click to start audio. A `?start=…` link preserves your destination through Play. Street inspections and section links launch directly. Automatic openings respect reduced motion and the in-game Camera motion preference.

The default flight starts in a hover at Seattle Center. Click the landscape to lock the pointer. Aim with the mouse or arrow keys and press Escape to release the pointer. With the pointer free, drag the landscape to aim and press Enter to fire.

Try **M → Start from → Needle flyby → Go there** or add `?renderer=webgpu&start=needle-flyby`. Hold **Shift + W** without turning. When the Needle passes on your left, hold **B**, release the movement keys, then release **B** once you stop. At 350 m/s the suit needs about 64 m to brake. Try **V** for the helmet view. **Bay hover** starts you just above the water, where a [linked pilot](docs/vertical-slice.md#use-the-latest-artist-export) kicks up spray.

To explore underwater, choose **M → Start from → Elliott Bay dive → Go there** or open `?renderer=webgpu&start=elliott-bay-dive`. Hold **Q** to descend and **Space** to surface. Release the controls below 1.6 m to hold depth. The [dive guide](docs/vertical-slice.md#elliott-bay-dive) covers the seabed, lighting and browser test.

To try the chest beam, open **M → Start from → Tower approach → Go there** or add `?renderer=webgpu&start=tower-approach`. The bundled map starts you facing the middle floors of an office tower. With at least 55% energy, hold **X** until the ring fills and release. A short burst cuts a local recess. A full shot can bring down the tower. **P → Restore buildings & restart** clears saved damage across the map.

Choose **M → Start from → Fifth and Union** or **Ballard and 22nd** for a sidewalk view of the street signs. Press **V** for the helmet view. At low speed near the ground the radar zooms in. Under the street name, **+** marks the closest cross street and the distance to its intersection.

At **Broad Street sidewalk**, walk forward with **W** until the **E** cue appears. Face the pedestrian, then tap **E** or hold it for a [three-hit combination](docs/vertical-slice.md#on-foot).

For [street clutter](docs/vertical-slice.md#street-clutter), choose **M → Start from → Broad Street curb**, **Fifth Avenue shops** or **Ballard curbside**. Press **V** to look down at the pavement. Look for cardboard bundles, bags, crushed bottles and windblown paper. Try a hard landing by a storm drain to scatter the fallen leaves.

For a [street-level flight](docs/asset-library/architecture.md), try `?renderer=webgpu&start=ballard-avenue`. Hold **W** to fly along the shop windows, then **Shift** to boost. **M → Start from** also offers **Market Street** and **Fifth Avenue**.

To inspect [building finishes](docs/asset-library/architecture.md#building-finishes), choose **Bellevue Avenue** for red brick, **Westlake Avenue** for slate-colored plaster or **Ballard rooftops** for shingles. Press **Y** for the scenic camera. Mapped colors and materials cover part of the city. The remaining buildings use estimated finishes.

For the [Queen Anne skyline](docs/asset-library/queen-anne.md), choose **M → Start from → Queen Anne Hill**. Try **Queen Anne climb** for the steep stretch above Prospect Street or **Kerry Park** for sunset over downtown. Press **Y** and then **]** to zoom in.

For a northbound flight, open **M → Start from → Interbay to Ballard → Go there** or append `?renderer=webgpu&start=interbay-to-ballard` to the local URL. Hold **W** to cross Salmon Bay, add **Shift** for boost and press **B** to brake. **M** also offers the bridge, locks and a ground-level lawn at Seattle Center. The dashed perimeter marks the fog bank. When the turn cue appears, reverse with **S** or turn the camera and fly back. [Route and coverage](docs/north-geography.md).

Use **M → Street name → Fly here** to arrive above the nearest open section of a named street. **Track street** keeps your position. The [street survey](docs/realism.md#survey-the-city) can also open individual sections by number.

Press **K** for live frame times, ground clearance, shoe and wheel contact, particle rebounds and nearby street activity. Add `?renderer=webgpu&inspect` to start the [street inspection](docs/realism.md) on Broad Street. Press **Y** to return to the cockpit or chase camera.

For a static browser build, run `npm run build` followed by `npm run preview`. Serve the contents of `dist/` at the web root over HTTPS or a loopback address. The static build keeps the pilot file local.

| Control | Action |
| --- | --- |
| W A S D | Walk, fly or strafe |
| F / Shift + F | Take off or land / heavy landing |
| B / G / C | Brake / freefall / crouch |
| Space / Q | Climb / descend |
| Shift | Boost |
| V | Helmet or third-person camera |
| E | Punch once, or hold for a three-hit combination |
| 1 / 2 / 3 | Pulse cannon, impact wave, survey scanner |
| Enter / click with the pointer captured | Use the equipped tool |
| Hold X, then release | Charge and fire the chest beam |
| J | Deploy shoulder jets |
| I / N / Shift + N | Inspect the suit / next clip / previous clip |
| U / Y / wheel | Hide HUD / scenic flight / scenic zoom |
| T / K | Toggle marine mist / show live measurements |
| M | Visit a viewpoint, fly to a street or track a landmark |
| H / P | Controls / pause menu |
| R | Return to Seattle Center without repairing buildings |

In a local checkout, the visible pilot and helmet hands require a compatible GLB. On loopback Vite, a link at `.tools/local-suits/DeltaPilot.glb` loads automatically. [Setup and re-export instructions](docs/vertical-slice.md#use-the-latest-artist-export) cover file selection, reload and animation previews. Without a linked file use **P → Settings → Local character file** to select one. The model stays local.

Optional personal media goes in `.tools/local-suits/` beside the pilot. Reload the local Vite page after changing a file. Use `?manual` to test without the linked media. The standard static build uses the bundled skyline film and original greeting.

- `flight.webm` replaces the opening film. Use a silent 12-second VP9 capture that ends at the start of the live approach. The player fits the whole path into the 6.059-second prelude.
- `intro.mp3` starts after the first frame completes. The current edit runs 6.589 seconds, with dialogue captions at 2.11 and 3.67 seconds. The flight audio rises after the second line.
- `inbound.mp3` continues the recording. Cut at a quiet point 3.42 seconds before the accent you want as the camera sweeps past the Space Needle. The game starts this file 0.53 seconds into live flight and uses the audio clock to time the camera. Replay uses the same timing. If the score is late, the flight continues without it.
- `welcome-home.mp3` provides the short “Welcome home, sir” greeting when the full intro is absent. Keep the line about one second long to match the caption.

In Settings, benchmark each preset on your computer. Ultra adds cloud and water detail plus supersampling. It is an experimental rendering preset. Photorealism remains a goal. The benchmark measures the paused scene, so assess performance during flight and destruction too.

## Map files

See [map sources and licenses](data/SOURCES.md). The combined map contains 6,298 street segments, 41,358 building outlines and a continuous coastline through Salmon Bay to Lake Union. Walkable path data is concentrated downtown. The terrain uses nested USGS 3DEP elevations. LiDAR supplies many roof estimates. Landmarks and other buildings still include inferred dimensions. See [control observations](docs/geographic-controls.md). The source databases have separate terms from the code. Confirm municipal redistribution terms before a public packaged release.

Press **P → Local map files**. To try another building layer, choose a ZIP containing a matching SHP, DBF and PRJ or a single polygon GeoJSON. Apply to restart with the local central outlines. The northern extension stays active. The replacement persists in IndexedDB for that browser origin. Use the same panel to restore the bundled layer. An archive with an unsupported projection, format or size may require preprocessing. Keep raw datasets outside the repository.

The MBTiles selector compares historical vector street names with the 287 current names in the same central extent. The game keeps the newer geometry. See [historical map tools](docs/MBTILES.md) for command-line inspection and comparison.

## Verify development changes

```sh
npm test
npm run build
```

Optional end-to-end checks use Python Playwright and installed Chromium. In a second terminal, with Vite running, run `python tests/browser.py` and pass the Vite URL as an argument if the port differs from 5173. Set `CHROMIUM_PATH` if Chromium is outside PATH. See the MBTiles guide for Python test dependencies.

Run `python3 tests/startup.py http://127.0.0.1:5173/ --webgpu` to check the title, deferred downloads, loading order, input during compilation, a delayed sky texture and recovery after a graphics failure. Omit `--webgpu` to exercise WebGL 2. The same test runs against the production preview.

Run `python3 tests/opening.py http://127.0.0.1:5173/ --webgpu` to hold the GPU completion signal and check silent loading, film and audio timing, live flight, replay, skipping during a delayed load, mute persistence and reduced motion. Add `--linked` to check the personal intro or greeting on the development server.

Run `python3 tests/core_beam.py http://127.0.0.1:5173/ --webgpu` for the [tower approach](docs/vertical-slice.md#tower-approach) in an isolated profile. Omit `--webgpu` for WebGL 2. Add `--manual` to test without the optional local character.

Run `python3 tests/weapon_audio.py http://127.0.0.1:5173/ --webgpu` to check weapon playback, impact timing, pause, mute and collapse in a fresh browser profile. Add `--linked` for paired palm shots with the local pilot.

Run `python3 tests/melee.py http://127.0.0.1:5173/ --webgpu` to walk up Broad Street, switch cameras during a combination and check that the pedestrian gets back up. The same renderer and model options apply.

Run `python3 tests/street_clutter.py --renderer webgpu` or `python3 tests/street_clutter.py --renderer webgl` to check ordinary play, clearance around dumpsters, impact physics and street details along three sidewalks. Use `--pilot` to test a linked pilot.

For the next development session, use [the local handoff prompt](docs/HANDOFF.md).
