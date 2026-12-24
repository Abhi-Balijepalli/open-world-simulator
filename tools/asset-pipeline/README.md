# Local character inspection and export tests

## Check a private DeltaPilot export

The game and the checker both read `.tools/local-suits/DeltaPilot.glb`. This ignored path can be a symbolic link to the artist's export. Re-export to the same location, wait for the write to finish, then run the check again and reload the local suit in the game. The checker accepts an explicit file path as well.

Use Node 24 at the repository root. Install the isolated dependencies once.

```sh
npm ci --prefix tools/asset-pipeline
node tools/asset-pipeline/check-local.mjs
node --test tools/asset-pipeline/check-local.test.mjs
```

For an export outside the project, run `node tools/asset-pipeline/check-local.mjs "$HOME/Downloads/DeltaPilot.glb"`. The [checker](check-local.mjs) reads one self-contained GLB into memory, rejects external buffers and images, and prints JSON to the terminal. It uses the Khronos glTF validator and decodes Meshopt in memory when present. It creates no files, sends no model data and needs no browser, Blender or GPU.

Check these details after a re-export.

- Use meters, +Y up and +Z forward. Place the bind-pose `Hips` above the origin. The game scales the rig using this height.
- Provide `Jet_L`, `Jet_R`, `Palm_L` and `Palm_R` markers. Each wrist needs a skin with `Forearm`, `Hand` and `Palm` joints sharing its side suffix.
- Give each animation a distinct name. The mixer requires `Idle`, `Hover` and `Fly`. Compare the reported clips, finger count and launcher names with the intended export.
- Review warnings even if the command succeeds. Inspect the actual deformations, camera framing and motion transitions with [the browser checks](../../tests/local_suit.py). Named joints alone do not establish correct skin weights or useful animation.

The owner's 2026-12-24 DeltaPilot export had 38 joints, 10 finger bones, both launchers and 19 clips including `DualFire`. The CPU check reported zero errors and 26 warnings. One material relies on generated tangents and 25 skinned meshes have parent nodes. Verify the normal map under directional light and test movement in the target renderer. The embedded notice identifies a noncommercial adaptation and refers to `NOTICE.txt`. Keep the model, its notices and derived renders local. The public project ships the loader and tooling.

## Optional Blender pose inspection

[The preview script](../blender/local_preview.py) imports a trusted local GLB without modifying the source or saving a scene. Blender includes its own Python. Run this only when a visual comparison is needed. The example limits the render to one image and a small JSON report under ignored `test-results/local-preview/`. Repeating it refreshes those outputs.

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  -P tools/blender/local_preview.py -- --views front
```

The other views are `back`, `helmet` and `flight`. Use `--flight DualFire --views flight` to inspect that clip or `--phase 0.5` to sample halfway through it. The [studio](../blender/studio.py) selects a supported Cycles GPU backend for the current process and falls back to CPU.

## Standalone nozzle fixture

The [nozzle generator](../blender/nozzle.py) exercises geometry, UV seams, a brushed titanium bake and twelve animated iris vanes. It is independent of the character and requires no game server. The original fixture code is covered by the [project license](../../LICENSE).

Run `tools/asset-pipeline/nozzle.sh` to generate it on demand. Use Blender 5.3.1 and KTX 4.4.2 or compatible installations. Set `BLENDER_BIN` and `KTX_BIN` to override the executable paths. The script checks the macOS application location and `tools/asset-pipeline/.tools/ktx/bin/ktx` before using PATH.

All outputs go under ignored `tools/asset-pipeline/.work/`. These include the editable Blender scene, preview, source GLB, 128 × 128 PNG and mipmapped KTX2 alternative. [The packer](pack.mjs) validates the source, compresses it with Meshopt and validates the decoded result. It verifies the morph animation before writing `nozzle.meshopt.glb`. These generated files are disposable and excluded from the game build.
