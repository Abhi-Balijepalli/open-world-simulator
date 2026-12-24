#!/bin/sh
# Capture the flight rig and generate the high-detail Blender scene plus delivery GLB.
set -eu
cd "$(dirname "$0")"
BLENDER_BIN=${BLENDER_BIN:-blender}
if [ "$BLENDER_BIN" = blender ] && [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
    BLENDER_BIN=/Applications/Blender.app/Contents/MacOS/Blender
fi
SERVER=${1:-http://127.0.0.1:5173}
if [ ! -r .work/nozzle.glb ]; then ./nozzle.sh; fi
python3 capture.py "$SERVER"
"$BLENDER_BIN" --factory-startup -b --python-exit-code 1 -P ../blender/kestrel.py -- .work
node pack.mjs .work/kestrel.glb .work/Kestrel.meshopt.glb
python3 ../validation/armor.py "$SERVER"
