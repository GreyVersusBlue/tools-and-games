"""Dressing kit: the small things the sets share (ART.md 2.3). Barrels,
sacks, baskets, buckets, stools, benches, candles and holders, torches in
brackets, hanging pots, pegs, hay forks, straw and hay, doors, shutters,
garlic braids, and the small table things of the look test.

Every function builds at the origin resting on z = 0 (or, for wall things,
with the wall face at y = 0 and the object standing out toward -Y) and
returns the root object.
"""
import math

import bpy
import bmesh
from mathutils import Vector, Matrix, noise

import common as C
import kit_props as KP
from kit_props import group, wire, strip, catmull, displace, _bm_box


# --------------------------------------------------------------------------
# straw and hay as real hair curves (thousands of stalks, cheap to render)
# --------------------------------------------------------------------------
def strands(name, paths, radius, mat, radius_tip=None):
    """paths: list of point lists (each >= 2 points). One hair-curves
    object; the material can read Hair Info > Random per stalk."""
    cv = bpy.data.hair_curves.new(name)
    sizes = [len(p) for p in paths]
    cv.add_curves(sizes)
    pos = cv.position_data
    k = 0
    for p in paths:
        for q in p:
            pos[k].vector = q
            k += 1
    try:
        rad = cv.attributes["radius"]
    except KeyError:
        rad = cv.attributes.new("radius", "FLOAT", "POINT")
    k = 0
    for p in paths:
        n = len(p)
        for i in range(n):
            t = i / max(1, n - 1)
            rt = radius if radius_tip is None else radius + (radius_tip - radius) * t
            rad.data[k].value = rt
            k += 1
    ob = bpy.data.objects.new(name, cv)
    C.link(ob)
    cv.materials.append(mat if isinstance(mat, bpy.types.Material) else C.M(mat))
    return ob


def _stalk(r, start, direction, length, curl=0.25, segs=5, droop=0.0, floor=None):
    pts = []
    d = Vector(direction).normalized()
    p = Vector(start)
    bend = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * curl
    step = length / (segs - 1)
    for i in range(segs):
        q = p.copy()
        if floor is not None:
            q.z = max(q.z, floor)
        pts.append(q)
        d = (d + bend * 0.6 + Vector((0, 0, -droop / segs))).normalized()
        bend = bend * 0.7 + Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.3, 0.3))) * curl * 0.5
        p = p + d * step
    return pts


def hay_scatter(name, center, radius, n=800, mat=None, length=(0.08, 0.30), salt=0, heap=0.0, floor=0.0,
                stretch=(1.0, 1.0), thick=0.0008):
    """Loose hay or straw lying on the ground: stalks mostly flat, criss-
    crossed, piling up to `heap` metres at the centre."""
    r = C.rng(salt)
    mat = mat or C.M("hay")
    paths = []
    cx, cy, cz = center
    for k in range(n):
        a = r.uniform(0, 2 * math.pi)
        d = radius * math.sqrt(r.random())
        x, y = cx + d * math.cos(a) * stretch[0], cy + d * math.sin(a) * stretch[1]
        h = heap * max(0.0, 1 - d / radius) ** 1.5 * r.random()
        z = floor + 0.002 + h
        ang = r.uniform(0, 2 * math.pi)
        dirv = (math.cos(ang), math.sin(ang), r.uniform(-0.15, 0.25 if h > 0.01 else 0.05))
        paths.append(_stalk(r, (x, y, z), dirv, r.uniform(*length), 0.9, 6, 0.1, floor=floor + 0.0015))
    return strands(name, paths, thick, mat, thick * 0.5)


def wisps(name, points, mat=None, salt=0, floor=0.0):
    """A few stray stalks at given (x, y) spots."""
    r = C.rng(salt)
    mat = mat or C.M("straw")
    paths = []
    for (x, y) in points:
        for k in range(r.randint(1, 4)):
            ang = r.uniform(0, 2 * math.pi)
            paths.append(_stalk(r, (x + r.uniform(-0.03, 0.03), y + r.uniform(-0.03, 0.03), floor + 0.002),
                                (math.cos(ang), math.sin(ang), 0.02), r.uniform(0.08, 0.25), 0.3, 5, 0.05,
                                floor=floor + 0.0015))
    return strands(name, paths, 0.0011, mat, 0.0007)


def hay_bundle(name, size=(0.5, 0.4, 0.3), n=1500, mat=None, salt=0):
    """A loose mound of hay (a fork-load, a heap by a stable door)."""
    r = C.rng(salt)
    mat = mat or C.M("hay")
    sx, sy, sz = size
    paths = []
    for k in range(n):
        u, v = r.uniform(-1, 1), r.uniform(-1, 1)
        if u * u + v * v > 1:
            continue
        h = sz * (1 - (u * u + v * v)) ** 0.7
        z = r.uniform(0, h)
        ang = r.uniform(0, 2 * math.pi)
        paths.append(_stalk(r, (u * sx / 2, v * sy / 2, z), (math.cos(ang), math.sin(ang), r.uniform(-0.4, 0.4)),
                            r.uniform(0.1, 0.35), 0.5, 5, 0.15, floor=0.0015))
    return strands(name, paths, 0.0013, mat, 0.0008)


# --------------------------------------------------------------------------
# vessels and containers
# --------------------------------------------------------------------------
def barrel(name="Barrel", h=0.80, salt=0, lid=True, wood=None):
    parts, rad = KP.stave_vessel(name, h=h, salt=salt, wood=wood,
                                 hoops=((0.06, 0.045), (0.22, 0.04), (0.78, 0.04), (0.94, 0.045)))
    if lid:
        rr = rad(h) - 0.012
        parts.append(C.lathe(name + "_lid", [(0, h - 0.035), (rr, h - 0.035), (rr, h - 0.012), (0, h - 0.012)], 48,
                             wood or C.M("oak", age="worn", scale=2.0), False))
    return group(name, parts)


def keg(name="Keg", salt=0):
    return barrel(name, h=0.45, salt=salt)


def bucket(name="Bucket", salt=0, tipped=False, water=False):
    """A stave bucket with two iron hoops and a rope handle. tipped=True
    lays it on its side (returns the root; rotate as needed)."""
    parts, rad = KP.stave_vessel(name, r_mid=0.15, r_end=0.13, h=0.30, staves=14,
                                 hoops=((0.15, 0.03), (0.82, 0.03)), wall=0.014, salt=salt)
    # taper: buckets are wider at the top
    for p in parts:
        if p.type == "MESH":
            for v in p.data.vertices:
                k = 0.88 + 0.24 * (v.co.z / 0.30)
                v.co.x *= k
                v.co.y *= k
    # rope handle
    hr = 0.16
    parts.append(wire(name + "_handle", [(-hr, 0, 0.27), (-hr * 0.9, 0, 0.38), (0, 0, 0.44), (hr * 0.9, 0, 0.38),
                                         (hr, 0, 0.27)], 0.006, C.M("rope"), smooth=True))
    root = group(name, parts)
    if tipped:
        root.rotation_euler = (0, math.radians(90), 0)
        root.location.z = 0.16
    return root


def sack(name="Sack", r=0.22, h=0.55, salt=0, mat=None, slump=0.2):
    """A tied hessian sack, full, slumped a little."""
    mat = mat or C.M("hessian")
    rr = C.rng(salt)
    prof = [(0.0, 0.0), (r * 0.8, 0.0), (r, 0.05), (r * 1.05, h * 0.35), (r * 0.95, h * 0.70), (r * 0.6, h * 0.86),
            (r * 0.18, h * 0.93), (r * 0.12, h * 0.95), (r * 0.25, h * 1.05), (r * 0.12, h * 1.08), (0, h * 1.07)]
    ob = C.lathe(name, prof, 32, mat, True, jitter=0.08, salt=salt)
    for v in ob.data.vertices:
        z = v.co.z / h
        v.co.x *= 1 + slump * (1 - z) * 0.4
        v.co.z *= 1 - slump * 0.15
    displace(ob, 0.02, 0.15, salt, levels=1)
    tie = wire(name + "_tie", [((r * 0.17) * math.cos(a), (r * 0.17) * math.sin(a), h * 0.92 * (1 - slump * 0.15))
                               for a in [j / 10 * 2 * math.pi for j in range(10)]], 0.004, C.M("rope"), cyclic=True)
    return group(name, [ob, tie])


def basket(name="Basket", r=0.20, h=0.16, salt=0, handle=True):
    """A woven willow basket: open, low, a bent handle."""
    wick = C.M("oak", age="new", scale=8.0)
    rr = C.rng(salt)
    parts = []
    # woven wall: rings of rods with a slight wave
    rows = 9
    for k in range(rows):
        z = 0.01 + k * (h - 0.01) / rows
        R = r * (0.85 + 0.15 * z / h)
        pts = [(R * math.cos(a) * (1 + 0.03 * math.sin(a * 13 + k)), R * math.sin(a) * (1 + 0.03 * math.sin(a * 13 + k)),
                z + 0.004 * math.sin(a * 13 + k * 1.7)) for a in [j / 40 * 2 * math.pi for j in range(40)]]
        parts.append(wire("%s_w%d" % (name, k), pts, 0.0065, wick, cyclic=True))
    # uprights
    for k in range(16):
        a = 2 * math.pi * k / 16
        parts.append(wire("%s_u%d" % (name, k), [(r * 0.85 * math.cos(a), r * 0.85 * math.sin(a), 0.0),
                                                (r * math.cos(a), r * math.sin(a), h)], 0.004, wick))
    parts.append(C.lathe(name + "_base", [(0, 0), (r * 0.86, 0), (r * 0.86, 0.012), (0, 0.012)], 32, wick, False))
    if handle:
        parts.append(wire(name + "_handle", [(-r, 0, h), (-r * 0.8, 0, h + 0.14), (0, 0, h + 0.2), (r * 0.8, 0, h + 0.14),
                                             (r, 0, h)], 0.008, wick))
    return group(name, parts)


def pewter_cup(name="PewterCup", salt=0):
    """A heavy pewter cup with a small foot and a wide handle."""
    pw = C.M("pewter")
    prof = [(0, 0), (0.032, 0), (0.033, 0.004), (0.026, 0.010), (0.030, 0.016), (0.038, 0.085), (0.040, 0.095),
            (0.037, 0.095), (0.035, 0.085), (0.027, 0.020), (0, 0.018)]
    cup = C.lathe(name, prof, 48, pw, True, jitter=0.008, salt=salt)
    h = wire(name + "_handle", [(0.035, 0, 0.080), (0.060, 0, 0.078), (0.066, 0, 0.055), (0.055, 0, 0.032),
                                (0.031, 0, 0.028)], 0.0045, pw)
    h.scale = (1, 1.6, 1)
    return group(name, [cup, h])


def coin(name="Coin", metal="silver", r=0.0095, t=0.0012, salt=0):
    """A thin hammered penny: slightly irregular round, a raised rim and a
    plain cross-and-pellets field with no letters."""
    m = C.M(metal)
    ob = C.lathe(name, [(0, 0), (r, 0), (r, t), (r * 0.9, t * 1.2), (r * 0.85, t * 0.9), (0, t * 0.9)], 40, m, True,
                 jitter=0.04, salt=salt)
    for k in range(2):
        bar = C.box_mesh("%s_x%d" % (name, k), (r * 1.3, r * 0.12, t * 0.25), (0, 0, t * 0.95), m)
        bar.rotation_euler = (0, 0, k * math.pi / 2)
        bar.parent = ob
    return ob


def ring(name="Ring", metal="gold", r=0.0095, t=0.0028):
    """A plain band ring."""
    m = C.M(metal)
    prof = [(r, 0), (r + t * 0.5, 0), (r + t, t * 0.9), (r + t * 0.5, t * 1.8), (r, t * 1.8)]
    ob = C.lathe(name, prof, 64, m, True)
    return ob


def wax_lump(name="Wax", salt=0):
    ob = C.lathe(name, [(0, 0), (0.016, 0), (0.017, 0.006), (0.012, 0.013), (0.005, 0.016), (0, 0.016)], 24, C.M("wax"),
                 True, jitter=0.18, salt=salt)
    displace(ob, 0.002, 0.008, salt, levels=1)
    return ob


def bread_heel(name="Bread", salt=0):
    """The heel end of a round loaf, cut face showing pale crumb."""
    crust = C.M("bread")
    crumb = C.M("flour", colour=(0.58, 0.47, 0.32))
    prof = [(0, 0), (0.07, 0), (0.085, 0.015), (0.083, 0.045), (0.065, 0.075), (0.035, 0.09), (0, 0.093)]
    ob = C.lathe(name, prof, 48, crust, True, jitter=0.05, salt=salt)
    displace(ob, 0.004, 0.03, salt, levels=1)
    # cut it: keep the far half, cap with a crumb face
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0.03, 0, 0), plane_no=(1, 0, 0), clear_outer=True)
    edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
    if edges:
        f = bmesh.ops.contextual_create(bm, geom=edges)
        for face in f.get("faces", []):
            face.material_index = 1
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.append(crumb)
    return ob


def folded_cloth(name="Cloth", w=0.18, d=0.13, layers=3, mat=None, salt=0):
    """A folded square of cloth: stacked soft layers with rounded fold edges."""
    mat = mat or C.M("linen")
    parts = []
    t = 0.004
    for k in range(layers):
        bm = bmesh.new()
        _bm_box(bm, (w - k * 0.004, d - k * 0.003, t), (k * 0.002, -k * 0.001, t / 2 + k * t * 0.95))
        ob = C.from_bmesh("%s_%d" % (name, k), bm, mat)
        C.add_mod(ob, "BEVEL", width=t * 0.48, segments=3, limit_method="NONE")
        C.subsurf(ob, 2)
        C.apply_all(ob)
        displace(ob, 0.0018, 0.03, salt + k, levels=0)
        parts.append(ob)
    return group(name, parts)


def leather_strip(name="Strap", length=0.30, w=0.025, salt=0):
    pts = [(-length / 2, 0, 0.003), (-length / 4, 0.01, 0.003), (0, -0.005, 0.006), (length / 4, 0.008, 0.003),
           (length / 2, 0.0, 0.003)]
    st = strip(name, catmull(pts, 6), w, 0.004, C.M("tack"), up=(0, 0, 1))
    # punched holes along one end: dark dots
    return st


def parchment_sheet(name="Sheet", w=0.22, d=0.16, ink=True, salt=0):
    return KP._sheet(name, w, d, C.M("parchment", ink=ink, lines=40.0, ink_amt=0.28), salt, curl=0.006)


def rope_coil(name="Coil", r_out=0.09, turns=4.5, thick=0.008, salt=0):
    pts = []
    n = int(turns * 16)
    for i in range(n + 1):
        t = i / n
        a = t * turns * 2 * math.pi
        rr = r_out - (r_out * 0.45) * t
        pts.append((rr * math.cos(a), rr * math.sin(a), thick + 0.002 * math.sin(a * 0.5)))
    return KP.rope(name, pts, thick, C.M("rope"), 3, 2.6, salt=salt, per=3)


# --------------------------------------------------------------------------
# candles, torches, fire
# --------------------------------------------------------------------------
def candle(name="Candle", h=0.16, r=0.012, lit=True, holder="iron", salt=0, glow=1.0):
    """A beeswax candle in a simple iron (or pewter) pricket dish, lit."""
    parts = []
    if holder:
        hm = C.M("iron") if holder == "iron" else C.M("pewter")
        parts.append(C.lathe(name + "_dish", [(0, 0), (0.05, 0), (0.055, 0.008), (0.05, 0.012), (0.012, 0.010),
                                              (0.010, 0.03), (0, 0.03)], 32, hm, True))
        z0 = 0.012
    else:
        z0 = 0.0
    wax = C.lathe(name + "_wax", [(0, z0), (r, z0), (r, z0 + h - 0.004), (r * 0.8, z0 + h), (r * 0.25, z0 + h - 0.003),
                                  (0, z0 + h - 0.003)], 24, C.M("beeswax"), True, jitter=0.03, salt=salt)
    parts.append(wax)
    # a drip or two down the side
    rr = C.rng(salt)
    for k in range(2):
        a = rr.uniform(0, 6.28)
        dl = rr.uniform(0.02, 0.06)
        parts.append(wire("%s_drip%d" % (name, k), [(r * math.cos(a), r * math.sin(a), z0 + h - 0.002),
                                                   (r * 1.08 * math.cos(a), r * 1.08 * math.sin(a), z0 + h - dl)],
                          0.0022, C.M("beeswax"), taper=[1.0, 0.6]))
    parts.append(wire(name + "_wick", [(0, 0, z0 + h - 0.004), (0.001, 0, z0 + h + 0.006)], 0.0006, C.M("dark")))
    if lit:
        fl = C.flame_mesh(name + "_flame", (0.001, 0, z0 + h + 0.004), 0.028, 0.0065, 25.0 * glow)
        parts.append(fl)
        parts.append(C.fire_light(name + "_light", (0.0, 0, z0 + h + 0.018), 4.0 * glow, 0.01))
    return group(name, parts)


def wall_torch(name="Torch", lit=True, glow=1.0, salt=0):
    """A torch in an iron wall bracket: wooden haft wrapped at the head with
    pitch-soaked rag, flame on top. Wall face at y = 0; the torch stands
    out toward -Y. Origin at the bracket's wall plate."""
    iron = C.M("iron")
    parts = [C.box_mesh(name + "_plate", (0.06, 0.01, 0.14), (0, -0.005, 0), iron)]
    parts.append(wire(name + "_arm", [(0, -0.01, -0.03), (0, -0.09, -0.02), (0, -0.12, 0.02)], 0.007, iron))
    parts.append(wire(name + "_ring", [(0.03 * math.cos(a), -0.12 + 0.03 * math.sin(a), 0.03)
                                       for a in [j / 12 * 2 * math.pi for j in range(12)]], 0.005, iron, cyclic=True))
    haft = wire(name + "_haft", [(0, -0.12, -0.12), (0, -0.13, 0.10), (0, -0.135, 0.30)], 0.018,
                C.M("oak", age="dark"), taper=[0.85, 1.0, 1.1])
    parts.append(haft)
    head = C.lathe(name + "_head", [(0, 0.26), (0.03, 0.26), (0.036, 0.30), (0.034, 0.36), (0.02, 0.38), (0, 0.38)], 16,
                   C.M("ash", colour=(0.10, 0.08, 0.06)), True, jitter=0.12, salt=salt)
    head.location = (0, -0.135, 0)
    parts.append(head)
    if lit:
        for k, (dx, dy, hh, ww) in enumerate(((0, 0, 0.20, 0.034), (0.014, 0.01, 0.14, 0.022), (-0.012, -0.008, 0.16, 0.02))):
            parts.append(C.flame_mesh("%s_fl%d" % (name, k), (dx, -0.135 + dy, 0.36), hh, ww, 18.0 * glow))
        parts.append(C.fire_light(name + "_light", (0, -0.17, 0.48), 260.0 * glow, 0.06))
    return group(name, parts)


# --------------------------------------------------------------------------
# furniture and tools
# --------------------------------------------------------------------------
def stool(name="Stool", h=0.45, r=0.17, salt=0):
    """A three-legged stool with a thick round seat."""
    oak = C.M("oak", age="worn")
    seat = C.lathe(name + "_seat", [(0, h - 0.04), (r, h - 0.04), (r + 0.004, h - 0.02), (r, h), (0, h)], 32, oak, True,
                   jitter=0.02, salt=salt)
    parts = [seat]
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.3
        parts.append(wire("%s_leg%d" % (name, k), [(r * 1.15 * math.cos(a), r * 1.15 * math.sin(a), 0),
                                                   (r * 0.55 * math.cos(a), r * 0.55 * math.sin(a), h - 0.03)],
                          0.018, oak, smooth=False))
    return group(name, parts)


def bench(name="Bench", length=1.6, h=0.45, salt=0):
    oak = C.M("oak", age="worn")
    top = C.box_mesh(name + "_top", (length, 0.28, 0.06), (0, 0, h - 0.03), oak)
    C.bevel(top, 0.006)
    parts = [top]
    for s in (-1, 1):
        parts.append(C.box_mesh(name + "_end%d" % s, (0.06, 0.24, h - 0.06), (s * (length / 2 - 0.15), 0, (h - 0.06) / 2), oak))
    return group(name, parts)


def pitchfork(name="Pitchfork", length=1.6):
    """A hay fork: ash haft and two (or three) forged iron tines. Lies
    along +X from the origin, tines at the far end."""
    oak = C.M("oak", age="worn", scale=3.0)
    iron = C.M("iron", kind="rusted")
    parts = [wire(name + "_haft", [(0, 0, 0.02), (length * 0.5, 0, 0.022), (length - 0.25, 0, 0.02)], 0.016, oak,
                  smooth=False)]
    parts.append(wire(name + "_ferrule", [(length - 0.27, 0, 0.02), (length - 0.20, 0, 0.02)], 0.019, iron, smooth=False))
    for k, dy in enumerate((-0.06, 0.0, 0.06)):
        parts.append(wire("%s_tine%d" % (name, k), [(length - 0.21, 0, 0.02), (length - 0.15, dy * 0.8, 0.022),
                                                   (length, dy, 0.03), (length + 0.06, dy * 1.05, 0.045)],
                          0.006, iron, taper=[1.0, 0.9, 0.7, 0.3]))
    return group(name, parts)


def peg(name="Peg", length=0.12):
    """A wooden peg driven into a wall (wall at y = 0, sticking out -Y)."""
    return wire(name, [(0, 0.02, 0), (0, -length * 0.7, 0.008), (0, -length, 0.03)], 0.014, C.M("oak", age="dark"),
                taper=[1.0, 0.95, 0.85])


def garlic_braid(name="Garlic", length=0.5, salt=0, kind="garlic"):
    """A hanging plait of garlic (or onions): bulbs on a straw plait. Hangs
    from z = 0 down to -length."""
    r = C.rng(salt)
    skin = C.M("bone", colour=(0.82, 0.74, 0.60)) if kind == "garlic" else C.M("bone", colour=(0.62, 0.36, 0.16))
    parts = [wire(name + "_plait", [(0, 0, 0), (0.01, 0, -length * 0.5), (0, 0, -length)], 0.012, C.M("straw"))]
    n = 9 if kind == "garlic" else 7
    for k in range(n):
        z = -length * (0.15 + 0.8 * k / n)
        a = r.uniform(0, 2 * math.pi)
        rad = 0.028 if kind == "garlic" else 0.04
        b = C.lathe("%s_b%d" % (name, k), [(0, 0), (rad * 0.6, rad * 0.2), (rad, rad * 0.9), (rad * 0.7, rad * 1.5),
                                          (rad * 0.2, rad * 1.9), (0, rad * 2.2)], 16, skin, True, jitter=0.1, salt=salt + k)
        b.location = (0.03 * math.cos(a), 0.03 * math.sin(a), z)
        b.rotation_euler = (math.pi + r.uniform(-0.6, 0.6), r.uniform(-0.6, 0.6), 0)
        parts.append(b)
    return group(name, parts)


# --------------------------------------------------------------------------
# doors and shutters
# --------------------------------------------------------------------------
def plank_door(name="Door", w=1.1, h=2.0, t=0.06, kind="old", straps=2, studs=False, salt=0, top="flat"):
    """A boarded oak door with forged iron strap hinges. Built in the XZ
    plane, hinge side at x = 0, door spanning to x = w, outer face at
    y = -t/2. top='round' gives an arched head (for arched doorways)."""
    wood = C.M("planks", kind=kind, scale=1.0)
    iron = C.M("iron")
    bm = bmesh.new()
    _bm_box(bm, (w, t, h), (w / 2, 0, h / 2))
    door = C.from_bmesh(name, bm, wood)
    if top == "round":
        # trim to a round head
        me = door.data
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6], cuts=16)
        for v in bm.verts:
            if v.co.z > h - 1e-6:
                x = (v.co.x - w / 2) / (w / 2)
                v.co.z = h - w / 2 + (w / 2) * math.sqrt(max(0.0, 1 - x * x))
        bm.to_mesh(me)
        bm.free()
    parts = [door]
    for k in range(straps):
        z = h * (0.18 + 0.64 * k / max(1, straps - 1))
        st = C.box_mesh("%s_strap%d" % (name, k), (w * 0.82, 0.008, 0.05), (w * 0.41, -t / 2 - 0.004, z), iron)
        C.bevel(st, 0.002)
        parts.append(st)
        # a flared end on the strap
        parts.append(C.lathe("%s_strapend%d" % (name, k), [(0, 0), (0.035, 0), (0.035, 0.008), (0, 0.008)], 16, iron))
        parts[-1].rotation_euler = (math.pi / 2, 0, 0)
        parts[-1].location = (w * 0.82, -t / 2, z)
        # nail heads along the strap
        for j in range(5):
            nl = C.lathe("%s_n%d_%d" % (name, k, j), [(0, 0), (0.007, 0), (0.005, 0.006), (0, 0.008)], 8, iron)
            nl.rotation_euler = (math.pi / 2, 0, 0)
            nl.location = (0.08 + j * w * 0.17, -t / 2 - 0.008, z)
            parts.append(nl)
    if studs:
        r = C.rng(salt)
        for i in range(6):
            for j in range(9):
                nl = C.lathe("%s_s%d_%d" % (name, i, j), [(0, 0), (0.012, 0), (0.008, 0.012), (0, 0.016)], 10, iron)
                nl.rotation_euler = (math.pi / 2, 0, 0)
                nl.location = (w * (0.1 + 0.8 * i / 5), -t / 2, h * (0.08 + 0.84 * j / 8))
                parts.append(nl)
    # ring pull
    parts.append(wire(name + "_pull", [(w * 0.82 + 0.04 * math.cos(a), -t / 2 - 0.02, h * 0.48 + 0.04 * math.sin(a))
                                       for a in [j / 16 * 2 * math.pi for j in range(16)]], 0.006, iron, cyclic=True))
    return group(name, parts)


def shutter(name="Shutter", w=0.4, h=0.7, t=0.035):
    """A plain board shutter with two ledges, hinge side at x = 0."""
    wood = C.M("planks", kind="weathered", scale=1.2)
    parts = [C.box_mesh(name, (w, t, h), (w / 2, 0, h / 2), wood)]
    for z in (0.15, 0.85):
        parts.append(C.box_mesh("%s_ledge%d" % (name, int(z * 10)), (w * 0.9, t * 0.8, 0.07), (w / 2, t * 0.9, h * z),
                                wood))
    return group(name, parts)


# --------------------------------------------------------------------------
# a wagon (B1)
# --------------------------------------------------------------------------
def wagon(name="Wagon", salt=0, cover=True):
    """A merchant's four-wheeled wagon, loaded, with a canvas tilt over
    hoops. 3.6 m long, facing +X. Plain, no lettering."""
    wood = C.M("planks", kind="weathered", scale=0.7)
    oak = C.M("oak", age="worn", scale=1.5)
    iron = C.M("iron")
    L, W, bed = 3.4, 1.5, 0.95
    parts = [C.box_mesh(name + "_bed", (L, W, 0.08), (0, 0, bed), wood)]
    for s in (-1, 1):
        parts.append(C.box_mesh("%s_side%d" % (name, s), (L, 0.05, 0.45), (0, s * W / 2, bed + 0.22), wood))
    for s in (-1, 1):
        parts.append(C.box_mesh("%s_end%d" % (name, s), (0.05, W, 0.45), (s * L / 2, 0, bed + 0.22), wood))
    # wheels: rim, hub, spokes
    for (x, R) in ((-1.15, 0.62), (1.15, 0.50)):
        for s in (-1, 1):
            y = s * (W / 2 + 0.12)
            rim = C.lathe("%s_rim%d%d" % (name, int(x * 10), s), [(R - 0.06, -0.04), (R, -0.04), (R, 0.04), (R - 0.06, 0.04)],
                          48, oak, False)
            tyre = C.lathe("%s_tyre%d%d" % (name, int(x * 10), s), [(R, -0.042), (R + 0.012, -0.042), (R + 0.012, 0.042), (R, 0.042)],
                           48, iron, False)
            hub = C.lathe("%s_hub%d%d" % (name, int(x * 10), s), [(0, -0.12), (0.10, -0.12), (0.12, 0), (0.10, 0.12), (0, 0.12)], 16, oak, True)
            spokes = []
            for k in range(10):
                a = 2 * math.pi * k / 10
                spokes.append(wire("%s_sp%d%d_%d" % (name, int(x * 10), s, k), [(0.08 * math.cos(a), 0.08 * math.sin(a), 0),
                                                                              ((R - 0.05) * math.cos(a), (R - 0.05) * math.sin(a), 0)],
                                   0.022, oak, smooth=False))
            wheel = group("%s_wheel%d%d" % (name, int(x * 10), s), [rim, tyre, hub] + spokes)
            wheel.rotation_euler = (math.pi / 2, 0, 0)
            wheel.location = (x, y, R + 0.012)
            parts.append(wheel)
    # load under the tilt: sacks and a barrel peeping out the back
    r = C.rng(salt)
    for k in range(4):
        sk = sack("%s_sack%d" % (name, k), 0.2, 0.5, salt + k)
        sk.location = (-L / 2 + 0.4 + k * 0.25, r.uniform(-0.4, 0.4), bed + 0.04)
        sk.rotation_euler = (r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), r.uniform(0, 3))
        parts.append(sk)
    if cover:
        # canvas tilt: a half-tube over hoops, sagging between them
        canvas = C.M("canvas")
        verts, faces = [], []
        nu, nv = 24, 16
        for i in range(nu + 1):
            x = -L / 2 + 0.25 + (L - 0.5) * i / nu
            sag = 0.05 * (1 - abs(math.cos(i / nu * 4 * math.pi)))
            for j in range(nv + 1):
                a = math.pi * j / nv
                verts.append((x, (W / 2 + 0.02) * math.cos(a), bed + 0.45 + (0.95 - sag) * math.sin(a)))
        for i in range(nu):
            for j in range(nv):
                a = i * (nv + 1) + j
                faces.append((a, a + nv + 1, a + nv + 2, a + 1))
        tilt = C.mesh_object(name + "_tilt", verts, faces, canvas, True)
        C.add_mod(tilt, "SOLIDIFY", thickness=0.006)
        displace(tilt, 0.02, 0.3, salt, levels=1)
        parts.append(tilt)
    # shafts forward
    for s in (-1, 1):
        parts.append(wire("%s_shaft%d" % (name, s), [(L / 2, s * 0.35, bed - 0.05), (L / 2 + 1.0, s * 0.33, 0.7),
                                                    (L / 2 + 2.0, s * 0.30, 0.45)], 0.035, oak, smooth=True))
    return group(name, parts)


def puddle(name="Puddle", r=0.5, salt=0, z=0.006, stretch=(1.0, 1.0)):
    """A spill of water on stone: an irregular, very thin sheet that darkens
    and glosses whatever it lies on."""
    rr = C.rng(salt)
    n = 48
    verts = [(0, 0, z)]
    ph = [rr.uniform(0, 6.28) for _ in range(4)]
    for i in range(n):
        a = 2 * math.pi * i / n
        k = 1 + 0.25 * math.sin(2 * a + ph[0]) + 0.15 * math.sin(3 * a + ph[1]) + 0.1 * math.sin(5 * a + ph[2])
        verts.append((r * k * math.cos(a) * stretch[0], r * k * math.sin(a) * stretch[1], z))
    faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    m = bpy.data.materials.new("wet")
    nt = m.node_tree
    bs = next(nd for nd in nt.nodes if nd.type == "BSDF_PRINCIPLED")
    bs.inputs["Base Color"].default_value = (0.01, 0.01, 0.01, 1)
    bs.inputs["Roughness"].default_value = 0.12
    # fade to nothing at the rim so the wet edge soaks in
    tc = nt.nodes.new("ShaderNodeTexCoord")
    gr = nt.nodes.new("ShaderNodeTexGradient")
    gr.gradient_type = "SPHERICAL"
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / (r * 1.3 * stretch[0]), 1 / (r * 1.3 * stretch[1]), 1)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs[0], gr.inputs["Vector"])
    rp = nt.nodes.new("ShaderNodeMapRange")
    rp.inputs["From Min"].default_value = 0.0
    rp.inputs["From Max"].default_value = 0.35
    rp.inputs["To Min"].default_value = 0.0
    rp.inputs["To Max"].default_value = 0.6
    nt.links.new(gr.outputs["Fac"], rp.inputs["Value"])
    nt.links.new(rp.outputs[0], bs.inputs["Alpha"])
    ob = C.mesh_object(name, verts, faces, m, True)
    ob.visible_shadow = False
    return ob


# --------------------------------------------------------------------------
# BATCH 3: shelves, tables, crates, kitchen things, small table pieces
# --------------------------------------------------------------------------
def shelf(name="Shelf", w=1.2, h=1.7, d=0.34, n=4, salt=0, wood=None):
    """A free-standing oak shelf unit: two uprights each side, n boards.
    Back toward +Y; stands on z = 0, centred on x."""
    wood = wood or C.M("oak", age="dark", scale=1.5)
    parts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(C.box_mesh("%s_up%d%d" % (name, sx, sy), (0.05, 0.05, h),
                                    (sx * (w / 2 - 0.025), sy * (d / 2 - 0.025), h / 2), wood))
    r = C.rng(salt)
    for k in range(n):
        z = 0.12 + k * (h - 0.2) / max(1, n - 1)
        b = C.box_mesh("%s_b%d" % (name, k), (w, d - 0.02, 0.028), (0, 0, z), wood)
        b.rotation_euler = (0, r.uniform(-0.006, 0.006), 0)
        parts.append(b)
    return group(name, parts)


def shelf_z(h=1.7, n=4, k=0):
    """Top surface height of board k of a shelf()."""
    return 0.12 + k * (h - 0.2) / max(1, n - 1) + 0.014


def crumbs(name, center, size, n=60, kind="bread", salt=0, trail=None, z=0.0, scale=1.0):
    """Small lumps on a floor or table: 'bread' crumbs, 'salt' grains,
    'mortar' bits. trail = ((x0, y0), (x1, y1)) strings most of them along
    a line (a trail leading somewhere)."""
    r = C.rng(salt)
    mat = {"bread": C.M("bread", colour=(0.42, 0.22, 0.08)), "salt": C.M("coarse_salt"),
           "mortar": C.M("mortar", colour=(0.50, 0.47, 0.41))}[kind]
    lo, hi = {"bread": (0.0015, 0.005), "salt": (0.0006, 0.0016), "mortar": (0.001, 0.006)}[kind]
    bm = bmesh.new()
    for k in range(n):
        if trail and r.random() < 0.75:
            t = r.random()
            x = trail[0][0] + (trail[1][0] - trail[0][0]) * t + r.gauss(0, size[0] * 0.08)
            y = trail[0][1] + (trail[1][1] - trail[0][1]) * t + r.gauss(0, size[1] * 0.08)
        else:
            x = center[0] + r.uniform(-size[0] / 2, size[0] / 2)
            y = center[1] + r.uniform(-size[1] / 2, size[1] / 2)
        s = r.uniform(lo, hi) * scale
        if kind == "bread":
            vs = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s)["verts"]
            for v in vs:
                v.co.x *= r.uniform(0.6, 1.4)
                v.co.z *= 0.6
        else:
            vs = bmesh.ops.create_cube(bm, size=s)["verts"]
        bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0),
                         matrix=Matrix.Rotation(r.uniform(0, 3), 3, Vector((r.random(), r.random(), r.random())).normalized()))
        bmesh.ops.translate(bm, verts=vs, vec=(x, y, z + s * 0.35))
    return C.from_bmesh(name, bm, mat)


def tally_stick(name="Tally", L=0.32, notches=19, salt=0):
    """A squared hazel tally stick with notches cut along one edge and a
    twist of cord round one end. Lies along X on z = 0."""
    r = C.rng(salt)
    wood = C.M("oak", age="new", scale=6.0)
    bm = bmesh.new()
    _bm_box(bm, (L, 0.016, 0.013), (0, 0, 0.0065))
    ob = C.from_bmesh(name + "_stick", bm, wood)
    C.bevel(ob, 0.0015)
    parts = [ob]
    dark = C.M("oak", age="dark", scale=6.0)
    x = -L / 2 + 0.03
    for k in range(notches):
        big = (k % 5 == 4)
        nb = bmesh.new()
        _bm_box(nb, (0.0022, 0.006 if big else 0.004, 0.004), (0, 0, 0))
        nk = C.from_bmesh("%s_n%d" % (name, k), nb, dark)
        nk.location = (x, -0.008 + 0.002, 0.0125)
        nk.rotation_euler = (0, 0, math.radians(r.uniform(-8, 8)))
        parts.append(nk)
        x += 0.011 + r.uniform(-0.002, 0.002) + (0.006 if big else 0)
    # cord round one end, a short tail
    pts = []
    for i in range(40):
        a = i / 40 * 4 * math.pi
        pts.append((L / 2 - 0.03 + i * 0.0003, 0.011 * math.cos(a), 0.0065 + 0.009 * math.sin(a)))
    pts += [(L / 2 - 0.016, -0.02, 0.002), (L / 2 + 0.01, -0.05, 0.0015)]
    parts.append(wire(name + "_cord", pts, 0.0011, C.M("rope", colour=(0.42, 0.33, 0.20))))
    return group(name, parts)


def carrot(name="Carrot", L=0.15, salt=0):
    r = C.rng(salt)
    prof = [(0.0, 0.0), (0.004, 0.01), (0.010, 0.05), (0.014, 0.11), (0.015, L - 0.01), (0.010, L), (0.0, L)]
    ob = C.lathe(name, prof, 16, C.M("clay", colour=(0.62, 0.20, 0.03)), True, jitter=0.06, salt=salt)
    ob.data.materials[0].node_tree.nodes  # keep material
    ob.rotation_euler = (0, math.radians(90), 0)
    tops = [wire("%s_top%d" % (name, k), [(0, 0, L), (r.uniform(-0.01, 0.01), r.uniform(-0.01, 0.01), L + 0.03),
                                          (r.uniform(-0.03, 0.03), r.uniform(-0.03, 0.03), L + r.uniform(0.05, 0.08))],
                 0.0015, C.M("herb", colour=(0.10, 0.16, 0.05))) for k in range(4)]
    root = group(name + "_g", [ob] + tops)
    for t in tops:
        t.rotation_euler = (0, math.radians(90), 0)
    root.location.z = 0.014
    return root


def onion(name="Onion", R=0.035, salt=0, red=False):
    col = (0.45, 0.10, 0.12) if red else (0.55, 0.32, 0.12)
    prof = [(0.0, 0.0), (0.012, 0.003), (R * 0.85, R * 0.4), (R, R * 0.9), (R * 0.8, R * 1.45), (R * 0.25, R * 1.8),
            (0.004, R * 2.1), (0.0, R * 2.15)]
    ob = C.lathe(name, prof, 24, C.M("clay", colour=col), True, jitter=0.04, salt=salt)
    return ob


def turnip(name="Turnip", R=0.04, salt=0):
    prof = [(0.0, 0.0), (0.002, 0.004), (R * 0.6, R * 0.35), (R, R * 0.9), (R * 0.9, R * 1.35), (R * 0.4, R * 1.6),
            (0.006, R * 1.7), (0.0, R * 1.72)]
    ob = C.lathe(name, prof, 24, C.M("clay", colour=(0.78, 0.70, 0.62)), True, jitter=0.04, salt=salt)
    top = C.lathe(name + "_purple", [(R * 0.92, R * 1.15), (R * 0.95, R * 1.3), (R * 0.45, R * 1.6), (0.006, R * 1.72),
                                     (0.0, R * 1.73)], 24, C.M("clay", colour=(0.36, 0.08, 0.20)), True)
    return group(name + "_g", [ob, top])


def cabbage_leaf(name="Leaf", s=0.08, salt=0):
    def fn(x, y):
        return (x, y, 0.012 * math.cos(x / s * math.pi) * math.cos(y / s * math.pi) + 0.003 * math.sin(x * 90 + salt))
    return KP.sheet(name, s, s * 0.8, 10, 8, C.M("herb", colour=(0.20, 0.30, 0.10)), fn, thick=0.0015)


def bone(name="Bone", L=0.16, salt=0):
    prof = [(0.0, 0.0), (0.020, 0.004), (0.024, 0.02), (0.012, 0.04), (0.010, L - 0.04), (0.013, L - 0.02),
            (0.021, L - 0.004), (0.0, L)]
    ob = C.lathe(name, prof, 16, C.M("bone"), True, jitter=0.08, salt=salt)
    ob.rotation_euler = (0, math.radians(90), 0)
    root = group(name + "_g", [ob])
    root.location.z = 0.02
    return root


def clay_jug(name="Jug", h=0.24, salt=0):
    prof = [(0.0, 0.0), (0.05, 0.0), (0.075, 0.05), (0.08, 0.10), (0.06, 0.17), (0.035, 0.205), (0.04, h),
            (0.034, h), (0.03, 0.21), (0.0, 0.2)]
    body = C.lathe(name + "_body", prof, 40, C.M("glazed", colour=(0.30, 0.22, 0.12)), True, jitter=0.01, salt=salt)
    handle = wire(name + "_h", [(0.035, 0, 0.205), (0.08, 0, 0.215), (0.095, 0, 0.16), (0.075, 0, 0.10)], 0.008,
                  C.M("glazed", colour=(0.30, 0.22, 0.12)))
    return group(name, [body, handle])


def wooden_spoon(name="Spoon", L=0.28):
    wood = C.M("oak", age="new", scale=6.0)
    bowl = C.lathe(name + "_bowl", [(0.0, 0.0), (0.02, 0.003), (0.024, 0.008), (0.0, 0.006)], 20, wood, True)
    bowl.scale = (1.0, 0.75, 1.0)
    bowl.location = (L / 2 - 0.02, 0, 0)
    haft = wire(name + "_haft", [(L / 2 - 0.045, 0, 0.007), (0, 0, 0.012), (-L / 2, 0, 0.014)], 0.005, wood,
                taper=[1.0, 0.9, 1.1])
    return group(name, [bowl, haft])


def table(name="Table", L=1.8, W=0.8, H=0.76, wood=None, salt=0):
    """A plain trestle-style table: thick scrubbed boards on two trestles."""
    wood = wood or C.M("oak", age="worn", scale=1.2)
    r = C.rng(salt)
    parts = []
    nb = 4
    for k in range(nb):
        y = -W / 2 + (k + 0.5) * W / nb
        b = C.box_mesh("%s_top%d" % (name, k), (L, W / nb - 0.004, 0.05), (0, y, H - 0.025), wood)
        b.rotation_euler = (r.uniform(-0.003, 0.003), 0, 0)
        C.bevel(b, 0.004)
        parts.append(b)
    for s in (-1, 1):
        x = s * (L / 2 - 0.25)
        parts.append(C.box_mesh("%s_tr%d" % (name, s), (0.08, W - 0.1, 0.08), (x, 0, H - 0.09), wood))
        for sy in (-1, 1):
            leg = C.box_mesh("%s_leg%d%d" % (name, s, sy), (0.07, 0.07, H - 0.12), (0, 0, 0), wood)
            leg.location = (x, sy * (W / 2 - 0.14), (H - 0.12) / 2)
            leg.rotation_euler = (sy * math.radians(8), 0, 0)
            parts.append(leg)
        parts.append(C.box_mesh("%s_ft%d" % (name, s), (0.08, W - 0.05, 0.06), (x, 0, 0.03), wood))
    parts.append(C.box_mesh(name + "_stretch", (L - 0.5, 0.06, 0.06), (0, 0, 0.25), wood))
    return group(name, parts)


def crate(name="Crate", size=(0.7, 0.5, 0.45), salt=0, rope=True, seal=True, wood=None):
    """A heavy board crate with corner battens, lid nailed down, roped both
    ways, a blob of wax on the knot. Stands on z = 0."""
    sx, sy, sz = size
    wood = wood or C.M("planks", kind="weathered", scale=0.4)
    bat = C.M("oak", age="dark", scale=2.0)
    r = C.rng(salt)
    parts = [C.box_mesh(name + "_body", (sx - 0.02, sy - 0.02, sz - 0.02), (0, 0, sz / 2), wood)]
    # plank seams: thin dark grooves
    nk = 4
    for k in range(1, nk):
        z = sz * k / nk
        parts.append(C.box_mesh("%s_seam%d" % (name, k), (sx - 0.015, sy - 0.015, 0.004), (0, 0, z), C.M("dark")))
    for ex in (-1, 1):
        for ey in (-1, 1):
            parts.append(C.box_mesh("%s_c%d%d" % (name, ex, ey), (0.05, 0.05, sz), (ex * (sx / 2 - 0.02), ey * (sy / 2 - 0.02), sz / 2), bat))
    for ex in (-1, 1):
        parts.append(C.box_mesh("%s_t%d" % (name, ex), (0.05, sy, 0.03), (ex * (sx / 2 - 0.05), 0, sz + 0.005), bat))
    if rope:
        rm = C.M("rope", colour=(0.50, 0.40, 0.26))
        rr = 0.008
        for k, (ax, L1, L2) in enumerate((("x", sx, sy), ("y", sy, sx))):
            pts = []
            h = L1 / 2 + rr
            for (u, z) in ((-h, 0.01), (-h, sz + rr), (h, sz + rr), (h, 0.01)):
                pts.append((u, 0.0, z) if ax == "x" else (0.0, u, z))
            parts.append(wire("%s_rope%d" % (name, k), pts, rr, rm, smooth=False))
        if seal:
            sb = KP.wax_blob(name + "_seal", 0.02, C.M("wax", colour=(0.42, 0.03, 0.025)), salt)
            sb.location = (0, 0, sz + rr * 2)
            parts.append(sb)
    root = group(name, parts)
    return root


def inkpot_quill(name="Ink", salt=0):
    pot = C.lathe(name + "_pot", [(0.0, 0.0), (0.028, 0.0), (0.03, 0.03), (0.018, 0.045), (0.012, 0.05), (0.009, 0.05),
                                  (0.009, 0.044), (0.0, 0.044)], 32, C.M("glazed", colour=(0.06, 0.05, 0.04)), True)
    ink = C.lathe(name + "_ink", [(0.0, 0.043), (0.009, 0.043), (0.0, 0.0431)], 16, C.M("ink"), False)
    quill_pts = [(0.0, 0.0, 0.02), (0.03, 0.005, 0.12), (0.06, 0.01, 0.24)]
    shaft = wire(name + "_shaft", quill_pts, 0.0018, C.M("bone", colour=(0.85, 0.80, 0.70)), taper=[0.8, 1.0, 0.4])

    def fn(x, y):
        t = (y + 0.075) / 0.15                       # 0 at the quill end, 1 at the tip
        wdt = math.sin(min(1.0, t * 1.15) * math.pi) * (0.6 + 0.4 * t)
        return (x * wdt + 0.004 * t, y, 0.003 * math.cos(y / 0.15 * math.pi))
    vane = KP.sheet(name + "_vane", 0.022, 0.15, 4, 16, C.M("feather", colour=(0.42, 0.38, 0.31)), fn, thick=0.0006)
    vane.location = (0.042, 0.02, 0.17)
    vane.rotation_euler = (math.radians(-80), math.radians(14), math.radians(80))
    return group(name, [pot, ink, shaft, vane])


def pigeonholes(name="Pigeonholes", cols=6, rows=5, cell=0.16, depth=0.3, salt=0, fill=0.8):
    """Wall pigeonholes of oak, most cells holding one to three rolled
    messages. Back at y = depth/2 side, open toward -Y; stands on z = 0."""
    wood = C.M("oak", age="dark", scale=1.5)
    W, H = cols * cell, rows * cell
    r = C.rng(salt)
    parts = [C.box_mesh(name + "_back", (W, 0.02, H), (0, depth / 2, H / 2), wood)]
    for i in range(cols + 1):
        parts.append(C.box_mesh("%s_v%d" % (name, i), (0.018, depth, H), (-W / 2 + i * cell, 0, H / 2), wood))
    for j in range(rows + 1):
        parts.append(C.box_mesh("%s_h%d" % (name, j), (W, depth, 0.018), (0, 0, j * cell), wood))
    tones = [(0.40, 0.32, 0.20), (0.34, 0.27, 0.17), (0.46, 0.38, 0.25)]
    for i in range(cols):
        for j in range(rows):
            if r.random() > fill:
                continue
            for k in range(r.choice((1, 1, 2, 3))):
                L = depth * r.uniform(0.75, 1.05)
                rr = r.uniform(0.012, 0.02)
                cx = -W / 2 + (i + 0.5) * cell + r.uniform(-cell * 0.25, cell * 0.25)
                cz = j * cell + 0.009 + rr + k * rr * 1.6
                sc = C.lathe("%s_s%d_%d_%d" % (name, i, j, k), [(0.0, 0.0), (rr, 0.0), (rr, L), (0.0, L)], 16,
                             C.M("parchment", tone=r.choice(tones)), False)
                sc.rotation_euler = (math.radians(90), 0, r.uniform(-0.05, 0.05))
                sc.location = (cx, -depth / 2 - r.uniform(0.0, 0.05) + L, cz)
                parts.append(sc)
    return group(name, parts)


def stool3(name="Stool", h=0.45, r=0.16, salt=0):
    """A three-legged stool (alias of stool with a different seed)."""
    return stool(name, h, r, salt)


def hook(name="Hook"):
    """An iron hook in a wall (wall at y = 0, out toward -Y)."""
    return wire(name, [(0, 0.02, 0), (0, -0.06, 0), (0, -0.085, 0.02), (0, -0.075, 0.045)], 0.005, C.M("iron"))
