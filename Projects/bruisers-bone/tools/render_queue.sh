#!/bin/bash
# Final renders, one at a time. Usage: render_queue.sh room [room...]
cd "$(dirname "$0")"
for r in "$@"; do
  echo "=== $r $(date +%T)"
  FINAL=1 blender -b --factory-startup -t 7 --python blender/rooms/$r.py 2>&1 | grep -E "RENDERED|Traceback|Error:|line [0-9]+" 
  mkdir -p final/$r && cp -r renders/$r/with.png renders/$r/meta.json renders/$r/masks final/$r/; cp renders/$r/bg_*.png final/$r/ 2>/dev/null 2>/dev/null
  echo "=== done $r $(date +%T)"
done
