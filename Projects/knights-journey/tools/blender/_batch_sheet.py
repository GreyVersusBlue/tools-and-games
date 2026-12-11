"""Labelled contact sheet for a delivery (plain Python with Pillow):

    python scripts/_batch_sheet.py previews/batch-3-sheet.webp out/scenes/C1.webp ... out/props/x.webp

Four tiles a row, 390 px wide, each captioned with its file name. Cutouts
(with alpha) sit on the cream card colour, as in the game.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, COLS, CAP = 390, 4, 22
out, files = sys.argv[1], sys.argv[2:]
tiles = []
for f in files:
    im = Image.open(f)
    if im.mode in ("RGBA", "LA"):
        bg = Image.new("RGB", im.size, (243, 232, 208))
        bg.paste(im, mask=im.split()[-1])
        im = bg
    im = im.convert("RGB")
    h = int(im.height * W / im.width)
    tiles.append((os.path.splitext(os.path.basename(f))[0], im.resize((W, h), Image.LANCZOS)))
try:
    font = ImageFont.truetype("arial.ttf", 15)
except OSError:
    font = ImageFont.load_default()
rows = [tiles[i:i + COLS] for i in range(0, len(tiles), COLS)]
heights = [max(t[1].height for t in r) + CAP for r in rows]
sheet = Image.new("RGB", (W * COLS, sum(heights)), (30, 26, 22))
d = ImageDraw.Draw(sheet)
y = 0
for r, rh in zip(rows, heights):
    for k, (name, im) in enumerate(r):
        sheet.paste(im, (k * W, y))
        d.text((k * W + 6, y + rh - CAP + 3), name, fill=(225, 215, 195), font=font)
    y += rh
sheet.save(out, quality=82)
print(out, sheet.size, os.path.getsize(out))
