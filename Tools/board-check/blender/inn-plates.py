"""inn-plates.py: grade out/inn/ into the files the homepage loads. Plain Python with Pillow, no Blender.

    python3 Tools/board-check/blender/inn-plates.py

Adds a little bloom around the lamps, writes assets/inn/lit.webp, dim.webp, close/<game>.webp and rooms.json (each
room's rectangle as fractions of the plate: left, top, right, bottom), and the homepage's share card
assets/og/the-inn.jpg. Prints the data-room value for each game's notice in index.html; check-inn.mjs compares them.
"""
import glob
import json
import os

from PIL import Image, ImageChops, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out", "inn")
SITE = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
DEST = os.path.join(SITE, "assets", "inn")


def graded(path):
    im = Image.open(path).convert("RGB")
    # the plate's own width sets the blur, so a close-up (a crop at four times the size) glows by the same amount
    w = 2880 * (4 if os.sep + "close" + os.sep in path else 1)
    hot = im.point(lambda v: max(0, int((v - 150) * 2.2)))
    glow = ImageChops.add(hot.filter(ImageFilter.GaussianBlur(w / 220)), hot.filter(ImageFilter.GaussianBlur(w / 55)), 2.2)
    return ImageChops.screen(im, glow.point(lambda v: int(v * .5)))


os.makedirs(os.path.join(DEST, "close"), exist_ok=True)
for name in ("lit", "dim"):
    im = graded(os.path.join(OUT, name + ".png"))
    im.save(os.path.join(DEST, name + ".webp"), quality=84, method=6)
    if name == "lit":
        w, h = im.size
        ch = int(w * 630 / 1200)
        im.crop((0, h - ch, w, h)).resize((1200, 630), Image.LANCZOS).save(os.path.join(SITE, "assets", "og", "the-inn.jpg"), quality=88)
for path in sorted(glob.glob(os.path.join(OUT, "close", "*.png"))):
    im = graded(path)
    im.thumbnail((1200, 900), Image.LANCZOS)
    im.save(os.path.join(DEST, "close", os.path.basename(path)[:-4] + ".webp"), quality=82, method=6)
rooms = json.load(open(os.path.join(OUT, "rooms.json")))
with open(os.path.join(DEST, "rooms.json"), "w") as f:
    f.write("{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in rooms.items()) + "\n}\n")
for k, v in rooms.items():
    print(f'{k:24} data-room="{" ".join(map(str, v))}"')
