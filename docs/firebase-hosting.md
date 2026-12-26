# Emerald City on Firebase Hosting

[Open the game in a desktop browser](https://emerald-city-flight-a79d46.web.app/). Choose **Watch trailer** for a 36-second flight over Seattle set to AC/DC’s “Shoot to Thrill”. **Play** starts the game with DeltaPilot and the cinematic opening. **Esc** skips the opening. **P → Settings → Local character file** accepts another compatible GLB for this session. **Restore DeltaPilot** loads the included pilot again.

The **emerald** Firebase CLI alias selects `emerald-city-flight-a79d46`. The [Hosting dashboard](https://console.firebase.google.com/project/emerald-city-flight-a79d46/hosting) shows deployment history and traffic. This site uses classic static Hosting on Spark. Billing was disabled when the project was created. There are no functions, databases, file uploads or server-side accounts for players.

## Builds

| Command | Result |
| --- | --- |
| `npm run dev` | Vite loads optional loopback files from `.tools/local-suits/`. |
| `npm run build` | Portable open-source build with the bundled greeting, live camera and local file picker. |
| `npm run hosting:build` | Rebuilds `dist/`, stages five pinned files, credits and notices, then verifies release contents. Requires the operator's separate media files. |
| `npm run hosting:emulate` | Serves the existing build at [127.0.0.1:5055](http://127.0.0.1:5055/) using an isolated demo project. |
| `npm run hosting:publish` | Runs the checks again and publishes the current `dist/` to the live **emerald** site. |

Use Node 24 with the lockfile and the [Firebase CLI](https://firebase.google.com/docs/cli). Run `npm ci` on a fresh checkout. Sign in to an authorized Firebase account in a browser. Keep account credentials out of source control. This project uses the operator's local sign-in and has no deploy token in the game.

## Release process

Work from the revision that should go live. Keep other contributors' work in progress outside the release checkout. Run the following in order.

```sh
npm test
npm run hosting:build
npm run hosting:emulate
```

With the emulator running, check in another terminal with Python Playwright and Chromium installed.

```sh
python3 tests/hosting.py
python3 tests/hosting.py --recovery
python3 tests/opening.py http://127.0.0.1:5055/ --linked --delay-intro
python3 tests/opening.py http://127.0.0.1:5055/ --linked --webgpu
python3 tests/browser.py http://127.0.0.1:5055/
```

After review, use `npm run hosting:publish`. Pass `-- --account EMAIL` when multiple CLI accounts are linked. Check [the live site](https://emerald-city-flight-a79d46.web.app/) with `python3 tests/hosting.py https://emerald-city-flight-a79d46.web.app/`. To recover a previous release, use **Roll back** on that version in the Hosting dashboard. Removing a file from Git does not remove it from a deployed release.

## Hosted pack

[The release inventory](../tools/hosting/pack.mjs) records source paths, SHA-256 digests and content-addressed URLs. The four inputs under `.tools/local-suits/` are DeltaPilot.glb, intro.mp3, inbound.mp3 and welcome-home.mp3. The fifth file is the checked-in trailer at `public/emerald-city.mp4`. The site serves these files publicly. The master video, original full recordings, source scene and raw maps stay outside the deployment.

The [flight trailer](../public/emerald-city.mp4) uses 12 shots rendered in Chromium on WebGL 2 at Ultra. Each 2160 × 1215 frame is scaled to 1920 × 1080 at 60 fps. The trailer uses the game’s pilot, reactor and building physics, with camera paths, extra sparks and bloom for the film. Flight, beam and collapse effects accompany an edit of the supplied AC/DC recording “Shoot to Thrill” (Iron Man 2 Version). The separate game opening keeps its existing audio.

| Time | Shot sequence |
| --- | --- |
| 0:00–0:10 | Fly in over Elliott Bay, bank toward the skyline and cross Queen Anne toward downtown. |
| 0:10–0:15 | Pass the Space Needle and turn toward the camera at sunset. |
| 0:15–0:23 | Charge the reactor, fire at the tower, follow the falling floors and accelerate away. The beam hits on frame 1,076, counting from zero. |
| 0:23–0:32 | Complete a continuous orbit of more than 360° under the aurora, then climb above downtown. |
| 0:32–0:36 | Close on the Space Needle overlooking Elliott Bay. |

The trailer credits [45 AI agents](agent-coordination/README.md#token-usage-and-api-cost), counting 44 workers and one lead. The [original Seattle map](https://github.com/Abhi-Balijepalli/open-world/blob/0761be841890c928e78a117432a678e43c21ae81/README.md) had 41,272 buildings and 6,298 street segments. The [SoDo expansion](north-geography.md) brought the totals to 41,453 buildings and 6,417 street segments, including 784 distinct street names.

The local master is `test-results/local/launch/Emerald-City-Inbound-60.mp4`. Both versions contain 2,160 frames and the same stereo AAC track. The browser copy is 47,124,728 bytes. The MP4 metadata carries the model, map and recording credits. Vite serves it at the public root. The hosting step moves that copy to its content-addressed URL. The game fetches it only when the viewer requests the trailer. To check the Vite copy, run `python3 tests/hosting.py http://127.0.0.1:5173/ --trailer-only` with the development server running. The check verifies the requested path, decoded audio, resolution, duration, seeking and dialog controls.

The Hosting emulator returns HTTP 200 and a complete file even for range requests. On loopback, the staged build therefore reads the trailer into a temporary object URL on demand so the browser can seek. Closing the dialog aborts any pending transfer and revokes that URL. Vite and the public site use native video streaming.

The web trailer keeps the source resolution, frame rate and audio stream. [The encoder script](../tools/hosting/trailer.mjs) uses FFmpeg with H.264 and fast start. Run it once for a new approved master, review the result and update the pin for the new encode. Different encoder builds can produce different bytes. Subsequent game builds copy the reviewed encode. Replacing a linked pilot or clip also requires reviewing its new hash and attribution before staging. No wildcard copies are used.

[The release notice](../tools/hosting/NOTICE.txt) identifies the original model, adaptation, license and recordings. Model attribution was reconstructed from the supplied original GLB metadata, the earlier rig and the flight demo credits. The supplied adaptation referred to a separate notice that was absent. The original code license does not extend to the model, characters, dialogue or recordings. Review permission for each intended use. The [U.S. Copyright Office](https://www.copyright.gov/fair-use/) explains why a noncommercial purpose alone does not settle fair use.

## Bandwidth and caching

Firebase [documents a 10 GB monthly no-cost transfer allowance](https://firebase.google.com/docs/hosting/usage-quotas-pricing). Once the free allowance and grace period are exhausted, Hosting can disable the site until the next month. Keep an eye on usage before sharing widely. The title page revalidates on each visit. Hashed game files and media cache for a year. The game starts fetching the model when the player presses Play. The trailer fetch starts separately on Watch trailer. The `?manual` query selects the standard experience for testing and does not change public file access.

## First release check on December 25, 2026

The verified site was built from `61e1710` in a clean staging directory. The operator used Firebase CLI 15.4.0, Node 24, Chromium 145 and an Apple M5 Pro with Metal. The release contains 62 files totaling 105,019,806 bytes on disk, including optional assets. The source checkout and Firebase configuration were excluded.

| Check | Observed result |
| --- | --- |
| Fresh production visit at 1440 × 900, WebGL 2 | 10.05 seconds from starting the engine to the ready mark, with both opening clips scheduled on a running AudioContext. This is one cold load and excludes the remainder of the skippable opening. |
| Title and film | About 0.60 MB of resources before Play. Native trailer controls, Escape and focus return worked. Hosting served a 206 byte-range response. The web encode is 19,485,552 bytes at 1080p30, with audio copied from the supplied montage. |
| First flight | Resource Timing reported 52.52 MB of transfers, with only headers reported for the opening WebM. Allow roughly another 7 MB for a complete film. Browser caching and media range requests affect repeat traffic. |
| Controls | Third-person flight, helmet view, 19 motions, restoring the included pilot, credits, audio replay, skip, mute and reduced motion passed. |
| Failure cases | An artificial 1.85-second intro delay reproduced an early timeout. The fix gives priority to the opening and starts the 1.3-second fallback timer when the camera is ready. A separate stalled request fell back to the greeting without late dialogue. The game also recovered after trailer and pilot 404s. |
| Release integrity | 419 Node tests passed. TypeScript, Vite, asset hashes and 14 dependency notices passed. The live index and model credit text matched staging. The local-only URLs and Firebase config returned 404. |

This check covers desktop gameplay and title layout down to 320 × 320. A phone-size title check does not establish touch gameplay support.

## Ultra flight and link preview · December 25, 2026

The playable release in `af28af6` and sharing update in `97a8f97` are on the same Spark site. The final release contains 66 files totaling 108,076,916 bytes. All 442 Node tests passed, including the release allowlist and file comparisons. Chromium 145 used Apple M5 Pro graphics through Metal.

| Check | Observed result |
| --- | --- |
| Launch | A fresh production visit with a saved Performance preference started in Ultra at 2160 × 1350 for a 1440 × 900 viewport. The GPU completed its first frame 10.116 seconds after startup. The first recording began 0.3 ms after that mark. Instruments appeared 16.90 seconds later. This was one run on the playable release. |
| Timing | With the GPU completion signal held on WebGL 2 and WebGPU, the recording, film and HUD stayed off. Replay, skip while loading, mute, reduced motion, a delayed voice line, failed requests and the standalone greeting passed in the emulator. |
| Trailer | Both versions are 816 frames at 1080p30. The 22,241,271-byte web encode has the same AAC stream as the 63,973,222-byte local master. The trailer starts only on request. Hosting returned HTTP 206 for a partial read. |
| Public site | A fresh browser played the trailer, returned focus to Watch trailer, started in Ultra, switched between views, opened Credits and restored DeltaPilot. Initial title resources were about 0.60 MB. |
| Shared link | With JavaScript disabled, Chromium read the [Open Graph](https://ogp.me/) and X card metadata, decoded the 1200 × 630 JPEG and loaded all three icon formats. Fetches with X, Facebook and Slack crawler user agents returned the same HTML as the release. These checks do not post to social services or measure their caches. |

The [link image](https://emerald-city-flight-a79d46.web.app/emerald-city-seattle.jpg) is a capture of the title screen with controls hidden. To regenerate it and the icon sizes, start Vite and run `python3 tools/hosting/brand.py` with Python Playwright installed. The SVG is the editable icon. Review changes to the four files under `public/` before release. If moving to a different domain, update the canonical URL, image links and corresponding browser test. Run `python3 tests/hosting.py https://emerald-city-flight-a79d46.web.app/ --preview-only` for a small check that skips game and trailer downloads.
