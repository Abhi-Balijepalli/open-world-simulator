# Emerald City — Seattle Flight Simulator

**[Play free in your browser](https://emerald-city-flight-a79d46.web.app/)** · **[Watch the flight trailer (0:36, 1080p60)](https://emerald-city-flight-a79d46.web.app/media/a2ba260aabb795ae/emerald-city.mp4)** · [Controls](#controls) · [Run locally](#run-locally) · [License](#license)

**41,453 buildings. 6,417 street segments. 2,733 business listings. One Iron Man–inspired suit.** Fly above downtown Seattle, bank around the Space Needle at sunset, then land on a rooftop in Ballard.

<a href="https://emerald-city-flight-a79d46.web.app/media/a2ba260aabb795ae/emerald-city.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="public/emerald-city-seattle.jpg">
    <img src="docs/asset-library/seattle-flight.webp" width="100%" alt="Watch the flight from Ballard to Seattle Center. The pilot fires a charged beam at a tower and circles the Space Needle under the aurora.">
  </picture>
</a>

Emerald City is an open-source, single-player flight simulator built with TypeScript, Three.js and Vite. The [hosted game](https://emerald-city-flight-a79d46.web.app/) includes DeltaPilot and the cinematic opening. Use a desktop browser with hardware acceleration, a keyboard and a mouse. No install or account required.

## First flight

Press **Play** and wait for the city and shaders to load. **Esc** skips the opening. Click the landscape to aim with the mouse. Hold **Shift + W** to boost and **B** to brake. Tap **V** to switch between chase and helmet views.

Pick a starting point below or use **M → Start from** in the game.

| Start here | Try this |
| --- | --- |
| [Needle flyby](https://emerald-city-flight-a79d46.web.app/?start=needle-flyby) | Boost straight ahead. Brake as the Space Needle passes on your left and watch the palm jets flare. |
| [Tower approach](https://emerald-city-flight-a79d46.web.app/?start=tower-approach) | Hold **X** to charge the chest beam. Release early to cut a recess in the wall, or fully charge it to bring down the tower. |
| [Elliott Bay dive](https://emerald-city-flight-a79d46.web.app/?start=elliott-bay-dive) | Start seven meters underwater. Swim through the herring, then hold **Space** to surface. |
| [Interbay to Ballard](https://emerald-city-flight-a79d46.web.app/?start=interbay-to-ballard) | Follow the bridge across Salmon Bay. Drop to street level for storefronts, moving traffic and pedestrians. |

## Explore Seattle

**[Compare street views](docs/asset-library/street-level.md)** or tour [Pike Place and the stadiums](docs/asset-library/city-tour.md). To visit the same places in the [live game](https://emerald-city-flight-a79d46.web.app/), press **M** and choose **Start from**.

Choose **Watch trailer** to fly from Ballard over Salmon Bay and Interbay, watch a charged beam bring down a tower at sunset, then circle the Space Needle under the aurora. The 36-second film is cut to AC/DC’s “Shoot to Thrill” and downloads only on request. Its mission briefing uses fictional figures. See [How we built Seattle](#how-we-built-seattle) for the project counts.

For a closer look in the game, start at **Fifth Avenue shops** and press **Y** to hide the pilot and instruments. Press **Y** again to resume normal play.

The live flight opens at **[Elliott Bay golden hour](docs/asset-library/city-tour.md#weather-and-performance)** by default. Look west from Belltown for the sun on the water, then turn toward downtown to see the warm light on the towers and Mount Rainier in the distance.

Open **M** to browse the north-up city map. Click a landmark label to inspect raised building outlines and nearby businesses. Search a name, choose a branch by street and distance, then select **Track** for a waypoint or **Fly here** for a nearby clear street or a featured viewpoint. Try **KAVU**, **Pike Place Chowder** or **Seattle Aquarium**. Select **Overview** to return to the city.

| Start from | What to look for |
| --- | --- |
| [Market clock](docs/asset-library/pike-place.md) or Post Alley | Red neon, the fish market, awnings, produce stalls and brick paving |
| [Aquarium entrance or Pier 59](docs/asset-library/aquarium.md) | The Ocean Pavilion, waterfront signs and the pedestrian plaza |
| [Hotel Ballard](docs/asset-library/ballard-historic.md), Majestic Bay or Leary Avenue | Historic shop fronts, the cinema marquee and apartment façades |
| [Ballard Library](docs/asset-library/ballard-historic.md) | The curved grass roof, timber rim and glazed reading room |
| [Interbay Golf Center or Interbay Stadium](docs/asset-library/interbay.md) | Two decks of hitting bays, field lights, bleachers and a press box |
| [Lumen Field or T-Mobile Park](docs/asset-library/stadium-district.md) | Descend through the roof opening, land on the field and boost back out |

Press **T** to cycle through Elliott Bay golden hour, Puget Sound sunset, Marine mist, Aurora dusk and Clear afternoon. Choose one directly under **P → Settings → Time and weather**. The game saves your choice on this device. **Y** hides the instruments for a clear view.

## How we built Seattle

The [playable area](docs/north-geography.md) stretches from the stadiums through downtown and Queen Anne to Ballard. Seattle street centerlines, OpenStreetMap footprints and USGS elevation data shape the city. LiDAR and aerial imagery inform roof heights and colors. Many façades and some heights are estimates. See the [map checks](docs/geographic-controls.md) and [street-level screenshots](docs/realism.md).

Over roughly **24 hours**, **33 AI agents** worked alongside the lead on rendering, geography, physics, flight and testing. Together they used **1.49 billion GPT-6.3 Astra tokens**. With 98.7% of input tokens cached, the estimated cost at standard API rates was **$881**. The [build log and cost breakdown](docs/agent-coordination/README.md#token-usage-and-api-cost) explain the estimate and how the agents were counted.

## Run locally

Use Node.js 24 and npm. The playable build is on the `feat/photorealistic-seattle-center` branch.

```sh
git clone --branch feat/photorealistic-seattle-center https://github.com/Abhi-Balijepalli/open-world.git
cd open-world
npm ci
npm run dev
```

Open the URL printed by Vite. Click **Play** or press **Enter**. The local build is playable without a character file. For a visible pilot and helmet hands, [load a compatible GLB](#local-pilot-and-opening-media). The hosted edition uses a [separate media pack](docs/firebase-hosting.md#hosted-pack).

WebGL 2 is the default. Select **WebGPU** on the title screen, add `?renderer=webgpu` to the URL or switch in **P → Settings → Graphics tools**. If WebGPU cannot start, the game tries WebGL 2.

Each launch starts in **Ultra · Photorealistic**. Use **P → Settings → Graphics this session** to change the preset until the next page load. Sound, camera motion and other preferences persist.

For a static browser build, run `npm run build` followed by `npm run preview`. Serve the contents of `dist/` at the web root over HTTPS or a loopback address. The static build keeps the pilot file local.

## Flight guide

<details>
<summary>Opening sequence, sound and launch options</summary>

Play preloads the Elliott Bay film and audio silently. The game compiles the scene and postprocessing shaders, draws the first frame and waits for the GPU to finish. Then the opening plays. The recorded sunset shot lasts about six seconds and leads into a 10.8-second live flight toward the Space Needle in your selected light. With a linked pilot the camera circles the suit and settles into chase view. Without a pilot it follows the skyline. If the film is unavailable the live camera covers the bay crossing. Flight controls and instruments appear when the sequence ends.

Press **Esc** to skip the opening at any point. **Space** also skips the live shot. **P → Replay opening flight** repeats the approach and opening audio, preserving building damage.

**P → Settings → Sound volume** changes the mix. Set it to zero to mute. The browser remembers the setting. The suit, wind and water respond to flight, and the closest three moving vehicles within 65 m pan past the camera. Pausing the game or hiding the tab silences the mix.

Add `?intro=0` to go straight from Play to flight, or `?autoplay` to skip the title too. Autoplay can require a keypress or click to start audio. A `?start=…` link preserves your destination through Play. Street inspections and section links launch directly. Automatic openings respect reduced motion and the in-game Camera motion preference.

</details>

<details>
<summary>Flight, underwater controls and building damage</summary>

The default flight starts in a hover at Seattle Center. Click the landscape to lock the pointer. Aim with the mouse or arrow keys and press Escape to release the pointer. With the pointer free, drag the landscape to aim and press Enter to fire.

Try **M → Start from → Needle flyby → Go there** or add `?renderer=webgpu&start=needle-flyby`. Hold **Shift + W** without turning. When the Needle passes on your left, hold **B**, release the movement keys, then release **B** once you stop. At 350 m/s the suit needs about 64 m to brake. Try **V** for the helmet view. **Bay hover** starts you just above the water, where a [linked pilot](docs/vertical-slice.md#use-the-latest-artist-export) kicks up spray.

To explore underwater, choose **M → Start from → Elliott Bay dive → Go there** or open `?renderer=webgpu&start=elliott-bay-dive`. Hold **Q** to descend and **Space** to surface. Release the controls below 1.6 m to hold depth. The [dive guide](docs/vertical-slice.md#elliott-bay-dive) covers the seabed, lighting and browser test.

To try the chest beam, open **M → Start from → Tower approach → Go there** or add `?renderer=webgpu&start=tower-approach`. The bundled map starts you facing the middle floors of an office tower. With at least 55% energy, hold **X** until the ring fills and release. A short burst cuts a local recess. A full shot can bring down the tower. **P → Restore buildings & restart** clears saved damage across the map.

Press **1** or **2** and then **Enter** to compare the pulse cannon with the heavier impact wave. Listen for the delay between firing and the sound returning from the wall. With a compatible pilot, **J** fires each shoulder launcher in turn.

At **Fifth Avenue**, press **V** for a centered view. Choose **3** and press **Enter** to scan a pedestrian or car. Switch to **1** or **2** and press **Enter** to fire. A hit knocks a pedestrian back or rocks a car on its suspension. Drivers brake and the queue clears when they pull away. These reactions are temporary. A nearer wall, car or pedestrian can block a shot.

</details>

<details>
<summary>Street signs, walking, neighborhood routes and map tools</summary>

Choose **M → Start from → Fifth and Union** or **Ballard and 22nd** for a sidewalk view of the street signs. Press **V** for the helmet view. At low speed near the ground the radar zooms in. Under the street name, **+** marks the closest cross street and the distance to its intersection.

At **Broad Street sidewalk**, walk forward with **W** until the **E** cue appears. Face the pedestrian, then tap **E** or hold it for a [three-hit combination](docs/vertical-slice.md#on-foot).

For [street clutter](docs/vertical-slice.md#street-clutter), choose **M → Start from → Broad Street curb**, **Fifth Avenue shops** or **Ballard curbside**. Press **V** to look down at the pavement. Look for cardboard bundles, bags, crushed bottles and windblown paper. Try a hard landing by a storm drain to scatter the fallen leaves.

For a [street-level flight](docs/asset-library/architecture.md), try `?renderer=webgpu&start=ballard-avenue`. Hold **W** to fly along the shop windows, then **Shift** to boost. **M → Start from** also offers **Market Street** and **Fifth Avenue**.

To inspect [building finishes](docs/asset-library/architecture.md#building-finishes), choose **Bellevue Avenue** for red brick, **Westlake Avenue** for slate-colored plaster or **Ballard rooftops** for shingles. Press **Y** for the scenic camera. Mapped colors and materials cover part of the city. The remaining buildings use estimated finishes.

For the [Queen Anne skyline](docs/asset-library/queen-anne.md), choose **M → Start from → Queen Anne Hill**. Try **Queen Anne climb** for the steep stretch above Prospect Street or **Kerry Park** for golden hour over downtown. Press **Y** and then **]** to zoom in.

For a northbound flight, open **M → Start from → Interbay to Ballard → Go there** or append `?renderer=webgpu&start=interbay-to-ballard` to the local URL. Hold **W** to cross Salmon Bay, add **Shift** for boost and press **B** to brake. **M** also offers the bridge, locks and a ground-level lawn at Seattle Center. The dashed perimeter marks the fog bank. When the turn cue appears, reverse with **S** or turn the camera and fly back. [Route and coverage](docs/north-geography.md).

Use **M → Street name → Fly here** to arrive above the nearest open section of a named street. **Track** keeps your position. The [street survey](docs/realism.md#survey-the-city) can also open individual sections by number.

Press **K** for live frame times, ground clearance, shoe and wheel contact, particle rebounds and nearby street activity. Add `?renderer=webgpu&inspect` to start the [street inspection](docs/realism.md) on Broad Street. Press **Y** to return to the cockpit or chase camera.

</details>

## Controls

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
| T / K | Cycle time and weather / show live measurements |
| M | Visit a viewpoint, fly to a street or track a landmark |
| H / P | Controls / pause menu |
| R | Return to Seattle Center without repairing buildings |

## Local pilot and opening media

In a local checkout, the visible pilot and helmet hands require a compatible GLB. On loopback Vite, a link at `.tools/local-suits/DeltaPilot.glb` loads automatically. [Setup and re-export instructions](docs/vertical-slice.md#use-the-latest-artist-export) cover file selection, reload and animation previews. Without a linked file use **P → Settings → Local character file** to select one. The model stays local.

<details>
<summary>Optional opening film and audio files</summary>

Optional personal media goes in `.tools/local-suits/` beside the pilot. Reload the local Vite page after changing a file. Use `?manual` to test without the linked media. The standard static build uses the bundled skyline film and original greeting.

- `flight.webm` replaces the opening film. Use a silent 12-second VP9 capture that ends at the start of the live approach. The player fits the whole path into the 6.059-second prelude.
- `intro.mp3` starts after the first frame completes. The current edit runs 6.589 seconds, with dialogue captions at 2.11 and 3.67 seconds. The flight audio rises after the second line.
- `inbound.mp3` continues the recording. Cut at a quiet point 3.42 seconds before the accent you want as the camera sweeps past the Space Needle. The game starts this file 0.53 seconds into live flight and uses the audio clock to time the camera. Replay uses the same timing. If the score is late, the flight continues without it.
- `welcome-home.mp3` provides the short “Welcome home, sir” greeting when the full intro is absent. Keep the line about one second long to match the caption.

</details>

## Map files

The bundled map contains 41,558 source outlines. After filtering, the game creates [41,453 buildings](docs/asset-library/architecture.md#building-finishes). The street index spans 784 distinct names. The [business directory](data/SOURCES.md#building-context-and-storefronts) is a map snapshot. Sign locations, cladding, balconies, lighting and pavement wear are partly inferred. Walkable path data is concentrated downtown. The coastline continues through Salmon Bay to Lake Union. See [map sources and licenses](data/SOURCES.md) before redistributing map data.

Press **P → Local map files**. To try another building layer, choose a ZIP containing a matching SHP, DBF and PRJ or a single polygon GeoJSON. Apply to restart with the local central outlines. The northern and SoDo extensions stay active. The replacement persists in IndexedDB for that browser origin. Use the same panel to restore the bundled layer. An archive with an unsupported projection, format or size may require preprocessing. Keep raw datasets outside the repository.

The MBTiles selector compares historical vector street names with the 287 current names in the same central extent. The game keeps the newer geometry. See [historical map tools](docs/MBTILES.md) for command-line inspection and comparison.

## Verify development changes

```sh
npm test
npm run build
```

In Settings, benchmark each preset on your computer. Ultra adds cloud and water detail plus supersampling. The benchmark measures the paused scene, so assess performance during flight and destruction too. See [screenshots and measured frame times](docs/performance/README.md).

<details>
<summary>Browser tests for startup, flight, weapons and street life</summary>

Optional end-to-end checks use Python Playwright and installed Chromium. In a second terminal, with Vite running, run `python tests/browser.py` and pass the Vite URL as an argument if the port differs from 5173. Set `CHROMIUM_PATH` if Chromium is outside PATH. See the MBTiles guide for Python test dependencies.

Run `python3 tests/startup.py http://127.0.0.1:5173/ --webgpu` to check the title, deferred downloads, loading order, input during compilation, a delayed sky texture and recovery after a graphics failure. Omit `--webgpu` to exercise WebGL 2. The same test runs against the production preview.

Run `python3 tests/opening.py http://127.0.0.1:5173/ --webgpu` to hold the GPU completion signal and check silent loading, film and audio timing, live flight, replay, skipping during a delayed load, mute persistence and reduced motion. Add `--linked` to check the personal intro or greeting on the development server.

Run `python3 tests/core_beam.py http://127.0.0.1:5173/ --webgpu` for the [tower approach](docs/vertical-slice.md#tower-approach) in an isolated profile. Omit `--webgpu` for WebGL 2. Add `--manual` to test without the optional local character.

Run `python3 tests/weapon_audio.py http://127.0.0.1:5173/ --webgpu` to check weapon playback, impact timing, pause, mute and collapse in a fresh browser profile. Add `--linked` for paired palm shots with the local pilot.

Run `python3 tests/street_targets.py http://127.0.0.1:5173/` to check cover, vehicle stops, parked suspension and pedestrian recovery on WebGPU and WebGL.

Run `python3 tests/melee.py http://127.0.0.1:5173/ --webgpu` to walk up Broad Street, switch cameras during a combination and check that the pedestrian gets back up. The same renderer and model options apply.

Run `python3 tests/street_clutter.py --renderer webgpu` or `python3 tests/street_clutter.py --renderer webgl` to check ordinary play, clearance around dumpsters, impact physics and street details along three sidewalks. Use `--pilot` to test a linked pilot.

</details>

## Contributing

Start with the [playable route](docs/vertical-slice.md), [development plan](docs/PLAN.md) and [local handoff](docs/HANDOFF.md). The [hosting guide](docs/firebase-hosting.md) covers the release pack, verification and bandwidth.

Use small commits with a reproducible test or flight path. Include the browser, GPU, resolution and frame timings with graphics reports. For location corrections include coordinates, date, source and redistribution terms. Keep generated caches, secrets and third-party character packs out of Git.

## License

The original game code and procedural assets are licensed under the [Apache License 2.0](LICENSE).

- **Map data** includes City of Seattle, USGS and USDA sources. The OpenStreetMap-derived databases credit © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and © [OpenMapTiles](https://www.openmaptiles.org/) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [data sources and terms](data/SOURCES.md) for each layer.
- **DeltaPilot and the hosted opening** feature an adaptation of [Grant Riley’s armor](https://sketchfab.com/3d-models/69dde1ad49e94852984e3d83928efd65) under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). The opening recordings have separate rights. See the [model and recording credits](tools/hosting/NOTICE.txt).
- **The flight trailer** shows the same adapted armor and uses an edit of the supplied AC/DC recording “Shoot to Thrill” (Iron Man 2 Version). The recording is outside the Apache and Creative Commons licenses. The [silent preview](docs/asset-library/README.md#readme-trailer-preview) contains six excerpts.
- **Libraries, fonts, textures and other assets** retain their respective licenses. See the [runtime notices](public/licensing/notices.txt) and [asset inventory](docs/asset-library/README.md).

Emerald City is an independent fan project with no official affiliation or endorsement.
