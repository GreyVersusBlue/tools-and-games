"""Icon test (plain Python with Pillow): each icon on the game's dark bar
#2b1f16 at 18, 20 and 24 px, then blown up with hard pixels so the result
can be judged, plus the 128 px shipped size.
python scripts/_icon_test.py out.png icon1.png icon2.png ..."""
import sys
from PIL import Image

BAR = (0x2b, 0x1f, 0x16)
out, files = sys.argv[1], sys.argv[2:]
rows = []
for f in files:
    im = Image.open(f).convert("RGBA")
    cells = []
    for px in (18, 20, 24):
        bg = Image.new("RGBA", (px + 8, px + 8), BAR + (255,))
        bg.alpha_composite(im.resize((px, px), Image.LANCZOS), (4, 4))
        cells.append(bg.resize(((px + 8) * 8, (px + 8) * 8), Image.NEAREST))
    bg = Image.new("RGBA", (136, 136), BAR + (255,))
    bg.alpha_composite(im.resize((128, 128), Image.LANCZOS), (4, 4))
    cells.append(bg.resize((272, 272), Image.LANCZOS))
    w = sum(c.width for c in cells) + 10 * len(cells)
    h = max(c.height for c in cells)
    row = Image.new("RGB", (w, h), (60, 60, 60))
    x = 0
    for c in cells:
        row.paste(c.convert("RGB"), (x, (h - c.height) // 2))
        x += c.width + 10
    rows.append(row)
sh = Image.new("RGB", (max(r.width for r in rows), sum(r.height + 10 for r in rows)), (60, 60, 60))
y = 0
for r in rows:
    sh.paste(r, (0, y))
    y += r.height + 10
sh.save(out)
print(out)
