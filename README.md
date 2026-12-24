# Emerald City

A single-player browser sandbox about powered flight, a changing Seattle and the people who live there. Fly from Seattle Center to Elliott Bay, switch between an external camera and a helmet view, and see what happens when a fast-moving suit meets a fragile world.

Read the [phased plan and simulation cases](docs/PLAN.md) before contributing. The roadmap describes goals. Playable features and controls are listed separately below.

## Contributing

Use small commits with a reproducible test or flight path. Include the browser, GPU, resolution and frame timings with graphics reports. For location corrections include coordinates, date, source and redistribution terms. Keep generated caches, secrets and third-party character packs out of Git.

Original code and procedural assets are licensed under Apache-2.0. Dependencies retain their own licenses. Record provenance, attribution and redistribution terms before adding any external assets or geographic data. Keep separately licensed datasets distinct from the engine.

## Run locally

Use Node.js 24, npm and a hardware-accelerated WebGL 2 browser.

```sh
git clone https://github.com/Abhi-Balijepalli/open-world.git
cd open-world
npm ci
npm run dev
```

Open the URL printed by Vite. Start in a hover at Seattle Center. Click the landscape to lock the pointer. Aim with the mouse or arrow keys and press Escape to release the pointer.

| Control | Action |
| --- | --- |
| W A S D | Fly or strafe |
| Space / Q | Climb / descend |
| Shift | Boost |
| V | Helmet or third-person camera |
| 1 / 2 / 3 | Pulse cannon, impact wave, survey scanner |
| F / click while captured | Use tool |
| M | Search streets or track a landmark |
| H / P | Controls / pause menu |
| R | Return to Seattle Center without repairing buildings |

In Settings, benchmark each preset on your computer. Ultra adds cloud and water detail plus supersampling. It is an experimental rendering preset. Photorealism remains a goal. The benchmark measures the paused scene, so assess performance during flight and destruction too.

## Map files

See [map sources and licenses](data/SOURCES.md). This demo includes a central Seattle street subset, walkable paths, building exteriors and two shoreline outlines. The terrain is flat. The scene uses approximate landmarks, generated materials and fallback heights. The source databases have separate terms from the code. Confirm municipal redistribution terms before a public packaged release.

Press **P → Local map files**. To try another building layer, choose a ZIP containing a matching SHP, DBF and PRJ or a single polygon GeoJSON. Apply to restart with the local outlines. The replacement persists in IndexedDB for that browser origin. Use the same panel to restore the bundled layer. An archive with an unsupported projection, format or size may require preprocessing. Keep raw datasets outside the repository.

The MBTiles selector compares historical vector street names with the current Seattle index. It does not replace the world. See [historical map tools](docs/MBTILES.md) for command-line inspection and comparison.

## Verify development changes

```sh
npm test
npm run build
```

Optional end-to-end checks use Python Playwright and installed Chromium. In a second terminal, with Vite running, run `python tests/browser.py` and pass the Vite URL as an argument if the port differs from 5173. Set `CHROMIUM_PATH` if Chromium is outside PATH. See the MBTiles guide for Python test dependencies.

For the next development session, use [the local handoff prompt](docs/HANDOFF.md).
