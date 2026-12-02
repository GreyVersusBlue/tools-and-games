#!/bin/sh
# Batch 5 finals (requests 3, 5, 13, 14, 15, 18 to 23), headless. Run from anywhere: sh scripts/render_batch5.sh
# BLENDER may be set to the Blender 5.3 executable; default is the Steam copy.
cd "$(dirname "$0")/.."
B="${BLENDER:-/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe}"
run() { echo "== $*"; "$B" -b --factory-startup -P "$@" 2>&1 | grep -E "RENDERED|SHIPPED|CHECK|Error|Traceback|GPU:|NO GPU|guard"; }
run scripts/a01_desk.py -- --final --light night
run scripts/a09_pass.py -- --final
run scripts/a10_caravanserai.py -- --final
run scripts/a15_goods.py -- --final --good incense
run scripts/a16_objects.py -- --final --obj batch5
echo "== done"
