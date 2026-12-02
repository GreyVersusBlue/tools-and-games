"""A16 objects: the pieces of paper, coins and seals the game lays on the
desk as cards, each seen straight down on a transparent ground.

    blender -b --factory-startup -P scripts/a16_objects.py -- --preview --obj letter-sealed
    blender -b --factory-startup -P scripts/a16_objects.py -- --final --obj all
    blender -b --factory-startup -P scripts/a16_objects.py -- --final --obj batch5

Batch 5: the five papers ship at exact pixel sizes (request 5); the sealed
letter is tied with thread and carries an illegible upside-down address
(request 14); the contract's foot has four soft ink strokes, not stamps
(request 13); seal 5 is a plain arc of leaves (request 18); three house seals
(request 22) and four marks (request 23) join the agents' seals.

Light: as on A01's desk by day. The sun there stands beyond the window at
the top of the picture, a little to the right; here a soft window light from
the same direction, so every shadow falls down and a little to the left.
Camera: the `long` lens straight down from far enough to frame the object;
the frame is fitted to each object's own size and shape.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C          # noqa: E402
import kit_props as P       # noqa: E402
import bpy                  # noqa: E402
from mathutils import Vector  # noqa: E402

LIGHT_AZ = 18.0             # same azimuth as A01's sun (a01_desk.SUN_TURN)
LIGHT_ELEV = 42.0
EXPOSURE = -1.3
PAPER = (0.80, 0.68, 0.48)          # the pale, even sheet the game writes on
PAPER_LETTER = (0.78, 0.66, 0.46)

# shipped longest side in pixels, from ART.md
SIZES = {"letter-sealed": 600, "letter-open": 1200, "sheet-blank": 1600, "contract": 1200,
         "ledger-open": 1600, "coins-few": 400, "coins-some": 400, "coins-many": 400}
# batch 5, request 5: the papers ship at exactly these sizes (width, height);
# the frame is padded to the aspect, so the paper keeps its own shape
EXACT = {"letter-sealed": (600, 300), "letter-open": (900, 1200), "sheet-blank": (1200, 1600),
         "contract": (600, 1200), "ledger-open": (1600, 1000)}
SEALS = {"seal-%d" % (i + 1): k for i, k in enumerate(P.DEVICES)}
HOUSES = dict(P.HOUSE_DEVICES)
MARKS = dict(P.MARK_DEVICES)
SIZES.update({k: 256 for k in list(SEALS) + list(HOUSES) + list(MARKS)})
SQUARE = {"coins-few", "coins-some", "coins-many"} | set(SEALS) | set(HOUSES) | set(MARKS)
BATCH5 = list(EXACT) + ["seal-5"] + list(HOUSES) + list(MARKS)


def _wave(x0, x1, y, salt, amp=0.0004, n=None, period=0.006):
    """A gentle wavering line from x0 to x1 at height y: no turns, no loops,
    so no letter shape can form."""
    r = C.rng(salt)
    n = n or max(12, int(abs(x1 - x0) / 0.00025))
    ph = r.uniform(0, 6.28)
    return [(x0 + (x1 - x0) * i / (n - 1),
             y + amp * math.sin(ph + (x1 - x0) * i / (n - 1) / period * 6.28) + r.uniform(-0.00008, 0.00008))
            for i in range(n)]


def letter_sealed():
    """Request 14: a packet tied with thread (no seal: it is optional), its
    outer face carrying an address in a few illegible lines, written upside
    down. Arabic script runs right to left with lines flush right; turned
    upside down they sit flush LEFT with ragged right ends, near the top
    edge. The lines are broken soft waves, never letter shapes."""
    P.letter_packet("Packet", w=0.11, d=0.050, salt=91)
    r = C.rng(1401)
    strokes = []
    x_start = -0.043
    for k, (y, length) in enumerate(((0.0135, 0.062), (0.0045, 0.050), (-0.0045, 0.030))):
        x = x_start
        end = x_start + length
        while x < end - 0.003:
            seg = min(end, x + r.uniform(0.006, 0.016))
            strokes.append((_wave(x, seg, y + r.uniform(-0.0004, 0.0004), 1410 + len(strokes),
                                  amp=0.00030, period=0.0065), r.uniform(0.0006, 0.0009)))
            x = seg + r.uniform(0.0016, 0.0035)
    P.ink_strokes("Address", strokes, C.M("soft_ink", opacity=0.62), z=0.00415)


def _sheet(name, w, d, mat, folds, salt):
    """Handmade sheet with fold lines: creases across (folds) and one down
    the middle, from being folded into a packet."""
    sh = P.sheet(name, w=w, d=d, mat=mat, curl=0.0012, salt=salt, folds=folds)
    # a crease down the middle as well
    for v in sh.data.vertices:
        v.co.z += 0.0006 * math.exp(-(v.co.x / 0.004) ** 2)
    return sh


def letter_open():
    m = C.M("paper", ink=True, tone=PAPER_LETTER, lines=58.0, ink_amt=0.34, line_rows=(0.36, 0.93))
    _sheet("LetterOpen", 0.162, 0.222, m, 3, 301)


def sheet_blank():
    m = C.M("paper", tone=PAPER, mottle=0.45)
    _sheet("SheetBlank", 0.162, 0.222, m, 3, 302)


def contract():
    W, D = 0.152, 0.32
    m = C.M("paper", ink=True, tone=PAPER_LETTER, lines=58.0, ink_amt=0.32, line_rows=(0.22, 0.93))
    _sheet("Contract", W, D, m, 4, 303)
    # request 13: at the foot, four short soft strokes of ink in a row, each
    # unreadable, as the witnesses' signatures (no stamps). Each is a
    # wavering pen line with a heavier start; no loops, no letter shapes.
    r = C.rng(1301)
    strokes = []
    for i in range(4):
        x = (i - 1.5) * 0.031 + r.uniform(-0.002, 0.002)
        y = -D / 2 + 0.034 + r.uniform(-0.002, 0.002)
        L = r.uniform(0.018, 0.024)
        strokes.append((_wave(x - L / 2, x + L / 2, y, 1310 + i, amp=r.uniform(0.0007, 0.0011),
                              period=r.uniform(0.006, 0.009)), r.uniform(0.0011, 0.0014)))
        # a short second stroke under part of it, as a pen's flourish
        x2 = x - L / 2 + r.uniform(0.002, 0.006)
        strokes.append((_wave(x2, x2 + L * r.uniform(0.35, 0.55), y - 0.0032, 1320 + i, amp=0.0004),
                        r.uniform(0.0007, 0.0009)))
    P.ink_strokes("Witnesses", strokes, C.M("soft_ink", opacity=0.58), z=0.0019)


def ledger_open():
    P.ledger("LedgerOpen", 0.32, 0.22, rows=((0.80, 0.92), (0.98, 0.99)), rule=0.55,
             tone=(0.78, 0.66, 0.46), ink_amt=(0.30, 0.0))


def _coins(spec, salt):
    r = C.rng(salt)
    for i, (kind, metal, n, x, y) in enumerate(spec):
        if kind == "stack":
            s = P.coin_stack("Stack%d" % i, metal, n, salt=salt + i)
        else:
            s = P.coin_scatter("Loose%d" % i, [(metal, n)], (0.045, 0.035), salt=salt + i)
        s.location = (x, y, 0)


def coins_few():
    _coins([("loose", "gold", 2, -0.006, 0.006), ("loose", "silver", 3, 0.010, -0.008)], 401)


def coins_some():
    _coins([("stack", "gold", 4, -0.016, 0.010), ("stack", "silver", 7, 0.012, 0.014),
            ("loose", "gold", 3, -0.010, -0.016), ("loose", "silver", 4, 0.016, -0.012)], 411)


def coins_many():
    _coins([("stack", "gold", 9, -0.024, 0.016), ("stack", "gold", 6, -0.002, 0.026),
            ("stack", "silver", 14, 0.022, 0.014), ("stack", "silver", 10, 0.030, -0.012),
            ("loose", "gold", 7, -0.016, -0.014), ("loose", "silver", 8, 0.006, -0.020),
            ("loose", "gold", 3, -0.034, -0.002)], 421)


BUILD = {"letter-sealed": letter_sealed, "letter-open": letter_open, "sheet-blank": sheet_blank,
         "contract": contract, "ledger-open": ledger_open, "coins-few": coins_few,
         "coins-some": coins_some, "coins-many": coins_many}


def _bounds():
    bpy.context.view_layer.update()
    lo, hi = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in bpy.context.scene.objects:
        if ob.type not in {"MESH", "CURVE"} or ob.name.startswith("ShadowCatcher"):
            continue
        ev = ob.evaluated_get(dg)
        if ob.type == "CURVE":
            # a curve's bound_box is not reliable here: use its points
            r = ob.data.bevel_depth
            pts = [Vector(pt.co[:3]) for sp in ob.data.splines for pt in sp.points]
            pts = [ob.matrix_world @ (q + Vector(o)) for q in pts for o in ((r, r, r), (-r, -r, -r))]
        else:
            pts = [ev.matrix_world @ Vector(c) for c in ev.bound_box]
        for p in pts:
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


def frame(name):
    """Fit render size and camera to the object: a margin all round, more
    at the bottom and left where the shadow falls."""
    lo, hi = _bounds()
    w, d = hi.x - lo.x, hi.y - lo.y
    sh = max(0.004, (hi.z - lo.z) / math.tan(math.radians(LIGHT_ELEV)))   # shadow length
    m = 0.05 * max(w, d)
    x0, x1 = lo.x - m - sh * 0.35, hi.x + m
    y0, y1 = lo.y - m - sh, hi.y + m
    if name in SQUARE:
        cx, cy, s = (x0 + x1) / 2, (y0 + y1) / 2, max(x1 - x0, y1 - y0)
        x0, x1, y0, y1 = cx - s / 2, cx + s / 2, cy - s / 2, cy + s / 2
    if name in EXACT:
        # pad the short way so the frame has exactly the shipped aspect
        want = EXACT[name][0] / EXACT[name][1]
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        fw, fh = x1 - x0, y1 - y0
        if fw / fh < want:
            fw = fh * want
        else:
            fh = fw / want
        x0, x1, y0, y1 = cx - fw / 2, cx + fw / 2, cy - fh / 2, cy + fh / 2
    fw, fh = x1 - x0, y1 - y0
    L = SIZES[name]
    if name in EXACT:
        ship = EXACT[name]
    elif fw >= fh:
        ship = (L, max(2, int(round(L * fh / fw / 2)) * 2))
    else:
        ship = (max(2, int(round(L * fw / fh / 2)) * 2), L)
    C.setup_render(ship[0] * 2, ship[1] * 2, transparent=True, exposure=EXPOSURE)
    lens = C.LENSES["long"]["mm"]
    dist = fw * lens / 36.0
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    C.camera("long", (cx, cy, dist), (cx, cy, 0.0))
    return ship


def build(name):
    C.reset()
    C.setup_render(64, 64, transparent=True, exposure=EXPOSURE)     # replaced in frame()
    C.window_light(az=LIGHT_AZ, elev=LIGHT_ELEV, dist=1.6, size=(0.8, 0.6), energy=110.0, fill=0.35)
    if name in SEALS:
        P.clay_seal("Seal", SEALS[name], salt=500 + list(SEALS).index(name))
    elif name in HOUSES:
        P.clay_seal("Seal", HOUSES[name], salt=520 + list(HOUSES).index(name), beads=20)
    elif name in MARKS:
        P.clay_seal("Seal", MARKS[name], salt=540 + list(MARKS).index(name))
    else:
        BUILD[name]()
    ship = frame(name)
    C.shadow_catcher(2.0, 0.0)
    return ship


def main():
    names = list(SIZES)
    groups = {"all": names, "seals": list(SEALS) + list(HOUSES) + list(MARKS), "batch5": BATCH5}
    C.parse_args(lambda p: p.add_argument("--obj", default="letter-sealed", choices=names + list(groups)))
    todo = groups.get(C.ARGS.obj, [C.ARGS.obj])
    for n in todo:
        ship = build(n)
        C.save_cutout(n, ship, "object")
    C.write_log("a16-" + C.ARGS.obj)


main()
