"""Contact sheet helper (runs in plain Python with Pillow, not Blender):
python scripts/_sheet.py out.jpg a.png b.png ... [--cream] [--w 480]"""
import sys
from PIL import Image, ImageDraw
args = sys.argv[1:]
cream = "--cream" in args
w = 480
if "--w" in args:
    w = int(args[args.index("--w") + 1]); args = [a for i, a in enumerate(args) if a != "--w" and args[i - 1] != "--w"]
args = [a for a in args if a != "--cream"]
out, files = args[0], args[1:]
ims = []
for f in files:
    im = Image.open(f)
    if im.mode == "RGBA" or cream:
        bg = Image.new("RGB", im.size, (243, 232, 208)); bg.paste(im, mask=im.split()[3] if im.mode == "RGBA" else None); im = bg
    im = im.convert("RGB"); h = int(im.height * w / im.width); ims.append(im.resize((w, h)))
cols = min(len(ims), 2 if w > 600 else 4)
rows = (len(ims) + cols - 1) // cols
H = max(i.height for i in ims)
sh = Image.new("RGB", (w * cols, H * rows), (40, 40, 40))
for k, im in enumerate(ims):
    sh.paste(im, ((k % cols) * w, (k // cols) * H))
sh.save(out, quality=88)
