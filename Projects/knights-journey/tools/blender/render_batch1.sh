#!/bin/sh
# Batch 1 finals: run from the KnightsJourney folder.
#   BLENDER=/path/to/blender sh scripts/render_batch1.sh            (finals)
#   BLENDER=/path/to/blender sh scripts/render_batch1.sh --preview  (quick look)
# Every script refuses a Blender other than the one pinned in common.py.
B="${BLENDER:-blender}"
MODE="${1:---final}"
set -e
run() { echo "== $1"; "$B" -b --factory-startup -P "scripts/$1" -- $MODE $2; }
run u00_look_test.py "--light both"
run u01_title.py
run s_start.py
run s_b1.py
run s_b2.py
run s_b3.py
run props.py "--prop all"
