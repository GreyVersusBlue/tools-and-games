"""Key plain-background photos into RGBA cut-outs. Run with Blender (for numpy):
blender -b --factory-startup --python key.py -- name=t1,t2[,hue] ...
Background is modelled from the top/left/right borders (the bottom edge is usually the subject's crop)."""
import bpy, numpy as np, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(os.path.dirname(HERE), "people", "raw")
CUT = os.path.join(os.path.dirname(HERE), "people", "cut")
os.makedirs(CUT, exist_ok=True)

def load(p):
    im = bpy.data.images.load(p); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1]  # top-down
    bpy.data.images.remove(im)
    return a

def save(a, p):
    h, w = a.shape[:2]
    im = bpy.data.images.new("o", w, h, alpha=True)
    im.pixels.foreach_set(np.ascontiguousarray(a[::-1], dtype=np.float32).ravel())
    im.filepath_raw = p; im.file_format = "PNG"; im.save()
    bpy.data.images.remove(im)

def down(a, f):
    h, w = a.shape[:2]; h2, w2 = h // f, w // f
    return a[:h2 * f, :w2 * f].reshape(h2, f, w2, f, -1).mean(axis=(1, 3))

def flood(cand, seeds, iters=2000):
    m = seeds & cand
    for _ in range(iters):
        g = m.copy()
        g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
        g &= cand
        if (g == m).all(): break
        m = g
    return m

def blur(x, r):
    if r <= 0: return x
    k = np.ones(2 * r + 1) / (2 * r + 1)
    x = np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 0, x)
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 1, x)

def key(name, t1, t2, maxh=1500, sides="tlr", hue=False, out=None, crop=None, erode=1):
    a = load(os.path.join(RAW, name + ".jpg"))
    if crop:  # (x0,y0,x1,y1) fractions
        h, w = a.shape[:2]; a = a[int(crop[1] * h):int(crop[3] * h), int(crop[0] * w):int(crop[2] * w)]
    f = max(1, a.shape[0] // maxh)
    if f > 1: a = down(a, f)
    rgb = a[..., :3]
    h, w = rgb.shape[:2]
    b = max(2, int(0.015 * min(h, w)))
    border = []
    if "t" in sides: border.append(rgb[:b].reshape(-1, 3))
    if "l" in sides: border.append(rgb[:, :b].reshape(-1, 3))
    if "r" in sides: border.append(rgb[:, -b:].reshape(-1, 3))
    if "b" in sides: border.append(rgb[-b:].reshape(-1, 3))
    border = np.concatenate(border)
    # local background: smooth gradient model = per-row median of side borders blended with global median
    bg = np.median(border, axis=0)
    rowbg = np.stack([np.median(np.concatenate([rgb[y, :b], rgb[y, -b:]]), axis=0) for y in range(h)])
    bgimg = np.broadcast_to(rowbg[:, None, :], rgb.shape) * 0.7 + bg * 0.3
    if hue:
        # chroma distance (ignores brightness) + some brightness
        def norm(c): return c / (c.sum(-1, keepdims=True) + 1e-4)
        d = np.linalg.norm(norm(rgb) - norm(bgimg), axis=-1) * 6 + np.abs(rgb.mean(-1) - bgimg.mean(-1)) * 0.6
    else:
        d = np.linalg.norm(rgb - bgimg, axis=-1)
    q = 4
    dq = down(d[..., None], q)[..., 0]
    cand = dq < t2
    seeds = np.zeros_like(cand)
    if "t" in sides: seeds[0] = True
    if "l" in sides: seeds[:, 0] = True
    if "r" in sides: seeds[:, -1] = True
    if "b" in sides: seeds[-1] = True
    reg = flood(cand, seeds)
    for _ in range(erode):  # grow region a touch so the soft edge is computed in full res
        g = reg.copy(); g[1:] |= reg[:-1]; g[:-1] |= reg[1:]; g[:, 1:] |= reg[:, :-1]; g[:, :-1] |= reg[:, 1:]; reg = g
    regf = np.repeat(np.repeat(reg, q, 0), q, 1)
    regf = np.pad(regf, ((0, h - regf.shape[0]), (0, w - regf.shape[1])), mode="edge")
    soft = np.clip((d - t1) / (t2 - t1), 0, 1)
    alpha = np.where(regf, soft, 1.0)
    alpha = np.clip(blur(alpha, 1), 0, 1)
    # remove isolated specks: alpha only where a blurred version is solid-ish
    sm = blur(alpha, 4); alpha = np.where(sm < 0.15, 0, alpha)
    # unmix background colour from edges
    am = np.clip(alpha, 0.05, 1)[..., None]
    fg = np.clip((rgb - (1 - am) * bgimg) / am, 0, 1)
    fg = np.where(alpha[..., None] > 0.98, rgb, fg)
    outa = np.concatenate([fg, alpha[..., None]], -1)
    ys, xs = np.where(alpha > 0.05)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pad = 4
    outa = outa[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad]
    save(outa, os.path.join(CUT, (out or name) + ".png"))
    print("KEYED", name, outa.shape, "bg", bg)

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for spec in args:
    nm, rest = spec.split("=")
    parts = rest.split(",")
    kw = {}
    for p in parts[2:]:
        k, v = p.split(":") if ":" in p else (p, "1")
        kw[k] = (v == "1") if k == "hue" else (v if k in ("sides", "out") else (tuple(float(x) for x in v.split("/")) if k == "crop" else int(v)))
    key(nm, float(parts[0]), float(parts[1]), **kw)
