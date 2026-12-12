#!/bin/bash
# Finals for the batch 5 scenes built with kit_b5, plus any ids given.
B="/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe"
for s in ${@:-g1 g3 g4 g5 g9 h2 h4}; do
  echo "=== s_$s"
  t0=$(date +%s)
  "$B" -b --factory-startup -P scripts/s_$s.py -- --final 2>&1 | grep -E "Saved|SHIPPED|Error|Traceback|guard"
  echo "TIME s_$s $(( $(date +%s) - t0 ))"
done
