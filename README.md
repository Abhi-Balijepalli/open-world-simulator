# Iron Man Open World Simulator

A single-player browser sandbox about powered flight, a changing Seattle and the people who live there. Fly between Seattle Center, Elliott Bay, Interbay and Ballard, switch between an external camera and a helmet view, and see what happens when a fast-moving suit meets a fragile world.

Start with the [Seattle Center vertical slice](docs/vertical-slice.md) for the playable route, [matching screenshots and measurements](docs/performance/README.md) for visual comparisons, and the [phased plan](docs/PLAN.md) for longer-term goals.

## Contributing

Use small commits with a reproducible test or flight path. Include the browser, GPU, resolution and frame timings with graphics reports. For location corrections include coordinates, date, source and redistribution terms. Keep generated caches, secrets and third-party character packs out of Git.

Original code and procedural assets are licensed under Apache-2.0. Dependencies retain their own licenses. Record provenance, attribution and redistribution terms before adding any external assets or geographic data. Keep separately licensed datasets distinct from the engine.

## Run locally

Use Node.js 24, npm and a hardware-accelerated desktop browser. WebGL 2 is the default. Select **WebGPU** on the title screen or add `?renderer=webgpu` to the URL. You can also switch from **P → Settings** during play.

```sh
git clone https://github.com/Abhi-Balijepalli/open-world.git
cd open-world
npm ci
npm run dev
```

Open the URL printed by Vite. Click **Play** or press **Enter**. Seattle starts loading when you launch. Seven steps cover engine startup, graphics, city geometry, street life, textures and the optional pilot, shader compilation and the first frame. If the browser cannot start WebGPU, the game tries WebGL 2.

The opening flight starts over Seattle Center. With a linked pilot, the camera follows the suit from a hovering close-up into the chase view. Without one, it pulls back from the Space Needle. **Esc** or **Space** skips the sequence. **P → Replay opening flight** returns to Seattle Center and plays it again, preserving building damage.

**P → Settings → Sound volume** changes the mix. Set it to zero to mute. The browser remembers the setting. The suit, wind and water respond to flight, and the closest three moving vehicles within 65 m pan past the camera. Pausing the game or hiding the tab silences the mix.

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

The visible pilot and helmet hands require a private, compatible GLB. On loopback Vite, a link at `.tools/local-suits/DeltaPilot.glb` loads automatically. [Setup and re-export instructions](docs/vertical-slice.md#use-the-latest-artist-export) cover file selection, reload and animation previews. Without a linked file use **P → Settings → Local character file** to select one. The model stays local.

An optional personal recording of “Welcome home, sir” goes at `.tools/local-suits/welcome-home.mp3`. Keep the line about one second long to match the caption. Reload the page and select **Play**. The loopback server reads this file locally. The static build uses the bundled original greeting. Use `?manual` in development to test without either private file.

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

Run `python3 tests/opening.py http://127.0.0.1:5173/ --webgpu` to check audio output, the handoff to flight, replay, skipping, mute persistence and reduced motion. Add `--linked` to check the personal greeting on the development server.

Run `python3 tests/core_beam.py http://127.0.0.1:5173/ --webgpu` for the [tower approach](docs/vertical-slice.md#tower-approach) in an isolated profile. Omit `--webgpu` for WebGL 2. Add `--manual` to test without the optional local character.

Run `python3 tests/melee.py http://127.0.0.1:5173/ --webgpu` to walk up Broad Street, switch cameras during a combination and check that the pedestrian gets back up. The same renderer and model options apply.

Run `python3 tests/street_clutter.py --renderer webgpu` or `python3 tests/street_clutter.py --renderer webgl` to check ordinary play, clearance around dumpsters, impact physics and street details along three sidewalks. Use `--pilot` to test a linked pilot.

For the next development session, use [the local handoff prompt](docs/HANDOFF.md).
