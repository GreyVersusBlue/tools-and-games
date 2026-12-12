#!/bin/bash
# Batch 4 finals: S-E1..S-E15, S-F1..S-F21. Run from the project root.
B="/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe"
for s in e1 e2 e3 e4 e5 e6 e7 e8 e9 e10 e11 e12 e14 f1 f3 f4 f5 f6 f7 f8 f9 f10 f11 f12 f13 f15 f16 f17 f19 f21; do
  echo "=== s_$s"
  t0=$(date +%s)
  "$B" -b --factory-startup -P scripts/s_$s.py -- --final 2>&1 | grep -E "Saved|SHIPPED|Error|Traceback|guard"
  echo "TIME s_$s $(( $(date +%s) - t0 ))"
done
