#!/bin/sh
# Build the independent animated nozzle fixture under .work only.
set -eu
cd "$(dirname "$0")"
BLENDER_BIN=${BLENDER_BIN:-blender}
if [ "$BLENDER_BIN" = blender ] && [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
    BLENDER_BIN=/Applications/Blender.app/Contents/MacOS/Blender
fi
KTX_BIN=${KTX_BIN:-ktx}
if [ "$KTX_BIN" = ktx ] && [ -x .tools/ktx/bin/ktx ]; then KTX_BIN=.tools/ktx/bin/ktx; fi

"$BLENDER_BIN" --factory-startup -b --python-exit-code 1 -P ../blender/nozzle.py -- .work
# Generate and check a separately usable mipmapped Basis Universal texture.
# The standalone GLB embeds the smaller PNG and needs no Basis decoder.
"$KTX_BIN" create --format R8G8B8A8_SRGB --assign-tf srgb --assign-primaries bt709 \
    --generate-mipmap --encode uastc --zstd 16 .work/titanium.png .work/titanium.ktx2
"$KTX_BIN" validate --gltf-basisu .work/titanium.ktx2
node pack.mjs
