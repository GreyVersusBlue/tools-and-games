"""S-B2: Salt and Boot Prints. Set: storeroom. Light: dusk. Lens: table.

Camera close and high above the stone floor, looking down and forward at
a trail of small boot prints crossing spilled coarse salt toward the dim
north-east corner. The open pork barrel stands at the left edge, its meat
sunk well below the old brine line. The last orange slit of dusk light
comes through the low window slit and rakes across the salt, so every
print throws a shadow. Beyond the spill the prints go on as faint salt
smudges. The child is not shown.

    blender -b --factory-startup -P scripts/s_b2.py -- --preview
    blender -b --factory-startup -P scripts/s_b2.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import bmesh
import numpy as np
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_props as KP
from sets import storeroom as SR

# dusk: the preset's 2-degree sun cannot clear the sill and reach the floor,
# so the sun is raised to 11 degrees and the sky tinted to keep it orange
SUN_TURN = -86.0
SUN_ELEV = 11.0
DUSK_TINT = (1.0, 0.55, 0.30)
EXPOSURE = 0.25
CAM = (-0.6, -2.2, 2.5)
TARGET = (0.35, 1.0, 0.1)

BARREL_AT = (-0.5, 1.05)
# the trail: from beside the barrel, along the light, toward the far corner
TRAIL = [(-0.12, 0.78), (0.28, 0.71), (0.68, 0.73), (1.05, 0.88), (1.42, 1.15), (1.80, 1.45), (2.15, 1.70),
         (2.50, 2.10)]
STRIDE = 0.30


def _trail_points():
    """Footfalls along the trail, alternating left and right."""
    P = [Vector((x, y, 0)) for x, y in TRAIL]
    pts = KP.catmull(P, 30)
    L = [0.0]
    for i in range(1, len(pts)):
        L.append(L[-1] + (pts[i] - pts[i - 1]).length)
    out = []
    d, k = 0.12, 0
    while d < L[-1]:
        i = next(j for j in range(len(L)) if L[j] >= d)
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = Vector((-t.y, t.x, 0))
        lr = 1 if k % 2 == 0 else -1
        c = pts[i] + side * (0.055 * lr)
        out.append((c.x, c.y, math.atan2(t.y, t.x), lr))
        d += STRIDE
        k += 1
    return out


def _sole_sdf(u, v):
    """Signed distance-ish to a small turnshoe sole (length 0.20 m): ball
    and heel ellipses joined. u along the foot (toe +), v across."""
    def ell(cu, cv, a, b):
        return (np.sqrt(((u - cu) / a) ** 2 + ((v - cv) / b) ** 2) - 1.0) * min(a, b)
    ball = ell(0.035, 0.0, 0.068, 0.036)
    heel = ell(-0.062, 0.0, 0.036, 0.029)
    waist = ell(-0.015, 0.0, 0.06, 0.026)
    return np.minimum(np.minimum(ball, heel), waist)


def salt_spill(prints):
    """The spill as one height-field mesh: a thin uneven layer of coarse
    salt, prints pressed through it with pushed-up rims. Zero thickness sits
    just below the floor so only the salt shows."""
    x0, x1, y0, y1 = -1.35, 2.0, -0.35, 1.5
    step = 0.004
    nx, ny = int((x1 - x0) / step), int((y1 - y0) / step)
    xs = np.linspace(x0, x1, nx + 1)
    ys = np.linspace(y0, y1, ny + 1)
    X, Y = np.meshgrid(xs, ys)
    r = np.random.default_rng(1250)

    # value noise via a few random sinusoids (cheap, deterministic)
    def wav(sc, n=6, seed=0):
        g = np.random.default_rng(seed)
        acc = np.zeros_like(X)
        for k in range(n):
            a = g.uniform(0, 2 * np.pi)
            f = sc * g.uniform(0.6, 1.6)
            acc += np.sin((X * np.cos(a) + Y * np.sin(a)) * f + g.uniform(0, 6.28)) / n
        return acc
    # spill shape: a fan from the barrel's foot toward +X, ragged edged
    bx, by = BARREL_AT
    dx, dy = X - bx, Y - by
    ang = np.arctan2(dy, dx)
    dist = np.hypot(dx, dy)
    reach = 1.45 + 0.35 * wav(5.0, 5, 1) + 0.2 * wav(14.0, 5, 2)
    fan = np.sqrt(np.clip(1.0 - np.abs(ang + 0.2) / 0.95, 0, 1))
    mask = np.clip((reach * fan - dist) / 0.25, 0, 1) * np.clip((dist - 0.30) / 0.10, 0, 1)
    mask *= np.clip(0.75 + 0.6 * wav(22.0, 6, 3), 0, 1)
    mask *= np.clip((Y - 0.22) / 0.22, 0, 1)        # keep the bottom band plain floor
    # thin, broken edge: the layer frays into bare floor rather than ending in a lip
    mask *= np.clip(0.6 + 0.7 * wav(90.0, 8, 6) + 1.6 * mask, 0, 1)
    global SPILL
    SPILL = (xs, ys, mask)
    t = mask * (0.0022 + 0.0012 * wav(60.0, 6, 4) + 0.0008 * wav(150.0, 6, 5))
    for (px, py, rot, lr) in prints:
        cu, su = math.cos(rot), math.sin(rot)
        u = (X - px) * cu + (Y - py) * su
        v = -(X - px) * su + (Y - py) * cu
        v = v - 0.004 * lr * (u / 0.1)            # a slight turn of the foot
        d = _sole_sdf(u, v)
        inside = d < 0
        t = np.where(inside, t * 0.12, t)
        rim = (d >= 0) & (d < 0.014)
        t = np.where(rim, t + mask * 0.0016 * (1 - d / 0.014), t)
    Z = t - 0.0011 + 0.0004 * wav(260.0, 6, 7)
    me = bpy.data.meshes.new("Salt")
    nv = (nx + 1) * (ny + 1)
    co = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1).astype(np.float32)
    me.vertices.add(nv)
    me.vertices.foreach_set("co", co.ravel())
    idx = np.arange(nv).reshape(ny + 1, nx + 1)
    a = idx[:-1, :-1].ravel()
    b = idx[:-1, 1:].ravel()
    c = idx[1:, 1:].ravel()
    d_ = idx[1:, :-1].ravel()
    quads = np.stack([a, b, c, d_], 1)
    nf = len(quads)
    me.loops.add(nf * 4)
    me.loops.foreach_set("vertex_index", quads.ravel().astype(np.int32))
    me.polygons.add(nf)
    me.polygons.foreach_set("loop_start", (np.arange(nf) * 4).astype(np.int32))
    me.update(calc_edges=True)
    me.validate()
    me.shade_smooth()
    ob = bpy.data.objects.new("Salt", me)
    C.link(ob)
    me.materials.append(C.M("coarse_salt", colour=(0.40, 0.39, 0.37)))
    return ob


def grains(n=6000, salt=7):
    """Loose crystals flicked beyond the spill's edge."""
    r = C.rng(salt)
    bm = bmesh.new()
    bx, by = BARREL_AT
    xs, ys, mask = SPILL
    k = 0
    while k < n:
        x, y = r.uniform(xs[0], xs[-1]), r.uniform(ys[0], ys[-1])
        m = mask[int((y - ys[0]) / (ys[-1] - ys[0]) * (len(ys) - 1)), int((x - xs[0]) / (xs[-1] - xs[0]) * (len(xs) - 1))]
        # most grains along the fraying edge, a few loose further out
        w = 1.0 if 0.02 < m < 0.6 else (0.012 if m <= 0.02 and y > 0.25 else 0.0)
        if r.random() > w:
            continue
        k += 1
        s = r.uniform(0.0012, 0.0028)
        res = bmesh.ops.create_cube(bm, size=s)
        vs = res["verts"]
        bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0),
                         matrix=__import__("mathutils").Matrix.Rotation(r.uniform(0, 3), 3, Vector((r.random(), r.random(), r.random())).normalized()))
        bmesh.ops.translate(bm, verts=vs, vec=(x, y, s * 0.3))
    return C.from_bmesh("Grains", bm, C.M("coarse_salt", colour=(0.40, 0.39, 0.37)))


def smudges(prints):
    """Beyond the spill each boot sheds salt: a print-shaped scatter of
    crystals that thins out toward the corner."""
    r = C.rng(91)
    bm = bmesh.new()
    xs, ys, mask = SPILL
    M3 = __import__("mathutils").Matrix
    for (px, py, rot, lr) in prints:
        if px < 0.95:
            continue
        fade = max(0.0, 1.0 - (px - 0.95) / 1.6)
        n = int(700 * fade)
        cu, su = math.cos(rot), math.sin(rot)
        k = 0
        tries = 0
        while k < n and tries < n * 20:
            tries += 1
            u, v = r.uniform(-0.11, 0.11), r.uniform(-0.045, 0.045)
            d = float(_sole_sdf(np.array(u), np.array(v)))
            # dense along the sole's edge, patchier in the middle
            w = 0.9 if -0.012 < d < 0.0 else (0.35 if d <= -0.012 else 0.0)
            if r.random() > w:
                continue
            x, y = px + u * cu - v * su, py + u * su + v * cu
            if 0 <= y - ys[0] < ys[-1] - ys[0] and 0 <= x - xs[0] < xs[-1] - xs[0]:
                if mask[int((y - ys[0]) / (ys[-1] - ys[0]) * (len(ys) - 1)), int((x - xs[0]) / (xs[-1] - xs[0]) * (len(xs) - 1))] > 0.3:
                    continue
            k += 1
            sz = r.uniform(0.001, 0.0022)
            vs = bmesh.ops.create_cube(bm, size=sz)["verts"]
            bmesh.ops.rotate(bm, verts=vs, cent=(0, 0, 0),
                             matrix=M3.Rotation(r.uniform(0, 3), 3, Vector((r.random(), r.random(), r.random())).normalized()))
            bmesh.ops.translate(bm, verts=vs, vec=(x, y, sz * 0.3))
    return C.from_bmesh("PrintSalt", bm, C.M("coarse_salt", colour=(0.40, 0.39, 0.37)))


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    S = SR.build()
    prints = _trail_points()
    salt_spill(prints)
    grains()
    smudges(prints)
    # a squat pork cask (wider and lower than the kit's 80 cm), so the
    # high camera can see down past the old brine line to the sunk meat
    br = KP.pork_barrel("PorkBarrel", level=0.62, line=0.95)
    br.location = (BARREL_AT[0], BARREL_AT[1], 0)
    br.scale = (1.1, 1.1, 0.82)
    lid = C.lathe("BarrelLid", [(0, 0), (0.25, 0), (0.25, 0.03), (0, 0.03)], 48, C.M("planks", kind="old", scale=1.5))
    lid.location = (BARREL_AT[0] + 0.51, BARREL_AT[1] + 0.1, 0.13)
    lid.rotation_euler = (0, math.radians(30), 0)
    SR.sacks_along_north(5, salt=40)
    SR.braids(salt=50)
    for i, (x, y) in enumerate(((2.4, -1.9), (2.55, -1.3))):
        KD.keg("Keg%d" % i, salt=60 + i).location = (x, y, 0)
    C.sky("dusk", sun_turn=SUN_TURN, elev=SUN_ELEV, tint=DUSK_TINT)
    # cool twilight from the stair door behind the camera: just enough to
    # find the barrel, the sacks and the far corner
    fl = bpy.data.lights.new("DoorFill", "AREA")
    fl.shape = "RECTANGLE"
    fl.size, fl.size_y = 1.0, 2.0
    fl.energy = 32.0
    fl.color = (0.62, 0.70, 0.92)
    fo = bpy.data.objects.new("DoorFill", fl)
    C.link(fo)
    fo.location = (-0.6, SR.Y0 + 0.05, 1.1)
    fo.rotation_euler = (math.radians(90), 0, 0)      # emits toward +Y, into the room
    # faint bounce off the lit salt, enough to find the pork sunk in the barrel
    bl = bpy.data.lights.new("BarrelBounce", "AREA")
    bl.size = 0.3
    bl.energy = 4.0
    bl.color = (1.0, 0.78, 0.6)
    bo = bpy.data.objects.new("BarrelBounce", bl)
    C.link(bo)
    bo.location = (BARREL_AT[0], BARREL_AT[1], 1.25)
    C.haze(0.05, (0.95, 0.80, 0.62), 0.6, box=((SR.X0, SR.Y0, 0), (SR.X1, SR.Y1, SR.H)))
    focus = (Vector(CAM) - Vector((0.6, 0.45, 0))).length
    return C.camera("table", CAM, TARGET, focus=focus, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("B2")
    C.write_log("s_b2")


main()
