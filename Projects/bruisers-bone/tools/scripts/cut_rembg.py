"""Cut out people/squirrels with rembg. usage: cut_rembg.py MODEL name[:maxh] ..."""
import sys, os, time
from PIL import Image
from rembg import remove, new_session
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW, CUT = os.path.join(A, "people", "raw"), os.path.join(A, "people", "cut")
os.makedirs(CUT, exist_ok=True)
model = sys.argv[1]; sess = new_session(model)
for spec in sys.argv[2:]:
    nm, _, mh = spec.partition(":"); mh = int(mh or 1600)
    t = time.time()
    im = Image.open(os.path.join(RAW, nm + ".jpg")).convert("RGB")
    if im.height > mh: im = im.resize((int(im.width * mh / im.height), mh), Image.LANCZOS)
    out = remove(im, session=sess, post_process_mask=True)
    bb = out.getchannel("A").point(lambda v: 255 if v > 12 else 0).getbbox()
    out = out.crop(bb)
    out.save(os.path.join(CUT, nm + ".png")); print("CUT", nm, out.size, round(time.time() - t, 1), "s", flush=True)
