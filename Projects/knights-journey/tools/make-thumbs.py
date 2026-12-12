"""Make the small scene thumbnails the teacher map (map.html) uses.

usage: python3 -I Projects/knights-journey/tools/make-thumbs.py

Reads art/scenes/<ID>.webp and writes art/thumbs/<ID>.webp at 320x180.
The full scenes are 1600x900 and about 9 MB together; 72 thumbnails are
about 1 MB, so the map loads in one go. Re-run after replacing any scene.
Needs Pillow (pip install pillow); everything else in the game is plain JS.
"""
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
src = root / "art" / "scenes"
out = root / "art" / "thumbs"
out.mkdir(exist_ok=True)

made = 0
for f in sorted(src.glob("*.webp")):
    im = Image.open(f).convert("RGB")
    im.thumbnail((320, 180), Image.LANCZOS)
    im.save(out / f.name, "WEBP", quality=72, method=6)
    made += 1

stale = [f.name for f in out.glob("*.webp") if not (src / f.name).exists()]
for name in stale:
    (out / name).unlink()
total = sum(f.stat().st_size for f in out.glob("*.webp"))
print(f"thumbs: {made} written, {len(stale)} stale removed, {total // 1024} KB total")
