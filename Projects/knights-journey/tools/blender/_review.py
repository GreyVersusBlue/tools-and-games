"""Review sheet for previews (plain Python with Pillow, not Blender):
python scripts/_review.py out.png id1 id2 ... [--dir masters/preview] [--w 360] [--cols 4]
Each cutout sits on the game's cream (#f3e8d0) with its id under it, and a
small 88 px copy in the corner, the size the satchel shows it at."""
import os
import sys
from PIL import Image, ImageDraw

args = sys.argv[1:]


def opt(name, default):
    global args
    if name in args:
        i = args.index(name)
        v = args[i + 1]
        args = args[:i] + args[i + 2:]
        return v
    return default


d = opt("--dir", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "masters", "preview"))
w = int(opt("--w", "360"))
cols = int(opt("--cols", "4"))
ext = opt("--ext", ".png")
out, ids = args[0], args[1:]
cells = []
for i in ids:
    p = i if os.path.exists(i) else os.path.join(d, i + ext)
    im = Image.open(p).convert("RGBA")
    bg = Image.new("RGBA", im.size, (243, 232, 208, 255))
    bg.alpha_composite(im)
    big = bg.convert("RGB").resize((w, w), Image.LANCZOS)
    small = bg.convert("RGB").resize((88, 88), Image.LANCZOS)
    big.paste(small, (w - 92, w - 92))
    cell = Image.new("RGB", (w, w + 22), (40, 40, 40))
    cell.paste(big, (0, 0))
    ImageDraw.Draw(cell).text((6, w + 5), os.path.basename(i), fill=(230, 230, 230))
    cells.append(cell)
rows = (len(cells) + cols - 1) // cols
sh = Image.new("RGB", (w * cols, (w + 22) * rows), (40, 40, 40))
for k, c in enumerate(cells):
    sh.paste(c, ((k % cols) * w, (k // cols) * (w + 22)))
sh.save(out)
print(out)
