# Kestrel asset production

The in-game pilot is assembled by [the articulated rig](../../src/armor.ts).
Each shoulder gimbal uses a shared, asynchronous [nozzle GLB](../../assets/characters/armor/runtime/nozzle.glb).
The game can start while its decoder and geometry load. A whole-suit GLB is
available for inspection and interchange without making the game download the
same armor twice.

## Generate both models

Use Node 24 and run `npm ci` at the repository root. In addition to the game
dependencies the authoring tools use an isolated npm package, Python Playwright,
a local WebGL 2 browser, [Blender 5.3.1](https://download.blender.org/release/Blender5.3/)
and the [Khronos KTX 4.4.2 CLI](https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2).
Blender includes its own Python and the glTF importer and exporter. On macOS the scripts
recognize `/Applications/Blender.app` and an unpacked KTX distribution in
`tools/asset-pipeline/.tools/ktx`. Otherwise put `blender` and `ktx` on PATH or
set `BLENDER_BIN` and `KTX_BIN` to absolute paths. Use a virtual environment
for Python dependencies. The runtime needs none of the authoring tools.

```sh
npm ci --prefix tools/asset-pipeline
python3 -m pip install playwright
python3 -m playwright install chromium
npm run dev -- --host 127.0.0.1
```

In another terminal at the repository root, use the port printed by Vite.
Set `CHROMIUM_PATH` to an existing Chromium executable to reuse it.

```sh
tools/asset-pipeline/nozzle.sh
tools/asset-pipeline/armor.sh http://127.0.0.1:5173
```

The first invocation of Cycles may compile GPU kernels. The scripts start an
isolated Blender process with factory settings and enable a supported Cycles
GPU backend for that process, with CPU fallback. Blender renders and intermediate
models live in `tools/asset-pipeline/.work/`. Copy hand-edited scenes elsewhere
before regenerating. The nozzle script also replaces the checked-in runtime GLB.

## Inspect the results

| Output under `.work/` | Purpose |
| --- | --- |
| `nozzle.blend`, `nozzle.png` | Procedural lathe profiles, UV seams, twelve pivoting thermal vanes and a 75 mm housing |
| `titanium.png`, `titanium.ktx2` | 128×128 Cycles bake and validated mipmapped UASTC alternative |
| `Kestrel.blend` | Editable mechanical pivots and animated iris shape keys with reversible weld and bevel modifiers |
| `kestrel.png`, `helmet.png`, `propulsion.png` | Cycles studio cameras |
| `kestrel.glb`, `Kestrel.meshopt.glb` | Portable 72-frame rig study before and after compression |
| `Kestrel-three.png` | The compressed model rendered by [the game loader](../../src/pipeline.ts) in Chromium |

The GLB uses meters and +Y up. In Blender +Z is up. Frame 8 raises the visor,
24 shows hover, and 48 shows a flight posture with the iris fully open. Animation
is driven by rigid pivots. The portable study omits game-only shaders, HUD,
wear effects and the live motion controller. The runtime drives both gimbals
and the shared engine’s `Open` shape key from flight inputs. For the small
nozzle the embedded PNG is 16,795 bytes, compared with 18,314 bytes for
mipmapped UASTC, and avoids loading a Basis decoder.

The original geometry, materials and animation are by Emerald City contributors
under Apache-2.0. The large editable source is reproducible from the versioned
scripts and rig. Keep generated Blender files and captures out of Git. Preserve
independent edits in an external versioned archive with the commit hash of the
source scripts.

## Validation

`pack.mjs` runs the Khronos glTF validator before compression and on a decoded
copy of the delivered buffer. Named morph meshes keep animation bindings distinct
on left and right wings while reusing their geometry buffers. The browser check
verifies height, vertex color, the metallic/roughness, emissive and coat maps,
wing rotation, both iris morphs and the WebGL draw. Repeat it without rebuilding
using `python3 tools/validation/armor.py http://127.0.0.1:5173`.

The Seattle Center build on Apple M5 Pro used Blender 5.3.1 with Metal and
Chromium 145. The authoring model evaluated to 344,031 triangles. The compressed
whole-suit study was 705,776 bytes and drew 93,392 triangles in 56 calls with
reused geometry counted for each visible instance. Its neutral height measured
1.936 m. Both models passed source and decoded validation with zero errors or
warnings. The shipping engine module was 220,916 bytes and 11,312 triangles.
These figures describe the asset check, separate from whole-game measurements.
