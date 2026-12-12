"""S-F14: A Prism on the Stone. Set: library. Light: day. Lens: table.
Second rework pass, back on the 50 mm lens. From the window opening,
close and low over the worn sill: a cut rock-crystal prism with a silver
cord, sharp in the morning sun; beyond and below it, soft, the library
floor with the arch of sunlight and a spill of red, gold and green over
the flagstones and the foot of a sloped desk, a closed manuscript, and
shelves of rolled scrolls."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_figures as KF
import kit_models as KM
import kit_props as KP
import kit_v2 as V2
import kit_v3 as V3
import sc

import bmesh
from sets import new_b4 as N

EXPOSURE = 0.5
P0 = Vector((3.235, 5.08, 0.957))
CAM = (3.30, 5.98, 1.40)
TARGET = (3.06, 4.60, 0.955)


def prism(name, L=0.135, s=0.056):
    h = s * math.sqrt(3) / 2
    tri = [(-s / 2, 0.0), (s / 2, 0.0), (0.0, h)]
    v = [(x, y, z) for x in (-L / 2, L / 2) for (y, z) in tri]
    f = [(2, 1, 0), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    pr = C.mesh_object(name + "_x", v, f, C.M("crystal"))
    bm = bmesh.new()
    bm.from_mesh(pr.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(pr.data)
    bm.free()
    C.bevel(pr, 0.0016, 2)
    ag = C.M("silver")
    xb = L / 2 - 0.008
    cap = KP.wire(name + "_band", [(xb, s / 2 + 0.001, 0.0005), (xb, 0, h + 0.0015), (xb, -s / 2 - 0.001, 0.0005)], 0.0014, ag, cyclic=True)
    # stood on end: local +X is up; the cord loops off the top and trails on the sill
    f0 = -L / 2 + 0.002
    pts = [(xb, 0.0, h + 0.002), (L / 2 + 0.012, 0.012, h + 0.006), (L / 2 - 0.03, 0.034, h + 0.012), (f0 + 0.03, 0.045, h + 0.02), (f0, 0.062, h + 0.045), (f0, 0.10, h + 0.05),
           (f0, 0.115, h + 0.015), (f0, 0.085, h - 0.015), (f0 + 0.02, 0.052, h - 0.004), (L / 2 - 0.035, 0.031, h + 0.004), (xb, 0.004, h + 0.002)]
    cord = KP.wire(name + "_cord", KP.catmull([Vector(p) for p in pts], 8), 0.0013, ag)
    return KP.group(name, [pr, cap, cord])


def build():
    V2.install()
    N.library()
    for o in [o.name for o in bpy.data.objects if o.name.startswith(("Shelf", "Book")) and o.parent is None]:
        sc.drop(o)
    # worn sill of three slabs, the bottom of the frame
    V3.blocks("Sill", [((2.63, 5.45, 0.905), (0.26, 0.47, 0.05)), ((3.11, 5.45, 0.905), (0.215, 0.47, 0.051)), ((3.49, 5.45, 0.905), (0.155, 0.47, 0.05))],
              V3.rock(tint=(1.0, 0.95, 0.88), val=1.0, vary=0.12, scale=1.6), salt=3, rough=0.003, r=0.02)
    pg = prism("Prism")
    pg.location = P0 + Vector((0, 0, 0.0675))
    from mathutils import Matrix
    pg.rotation_euler = (Matrix.Rotation(math.radians(64), 3, 'Z') @ Matrix.Rotation(math.radians(-90), 3, 'Y')).to_euler()
    # floor of modelled flags
    V3.blocks("Flags", [((c[0], c[2], -0.035 + 0.004 * ((i * 7) % 3 - 1)), (h[0], h[2], 0.04)) for i, (c, h) in enumerate(V3.lay(0.0, 6.0, 0.0, 5.0, row=(0.36, 0.5), run=(0.4, 0.75), salt=8))],
              V3.rock(tint=(0.92, 0.95, 1.0), val=0.75, vary=0.25), salt=9, rough=0.004, r=0.014)
    # shelves of scrolls along the far wall
    r = C.rng(21)
    oak = C.M("oak", age="worn", scale=1.3)
    for x in (0.6, 2.1, 3.6, 5.1):
        C.box_mesh("ShUp%d" % int(x * 10), (0.07, 0.36, 2.2), (x, 0.2, 1.1), oak)
    for k in range(6):
        C.box_mesh("ShB%d" % k, (4.6, 0.36, 0.04), (2.85, 0.2, 0.10 + k * 0.34), oak)
        x = 0.72
        while x < 5.0:
            if min(abs(x - u) for u in (2.1, 3.6)) > 0.09:
                for j in range(r.randint(1, 3)):
                    rr = r.uniform(0.028, 0.042)
                    s = C.lathe("Scr%d_%d_%d" % (k, int(x * 100), j), [(rr * 0.35, 0), (rr, 0), (rr, 0.30), (rr * 0.35, 0.30)], 14,
                                C.M("paper", ink=False, tone=r.choice([(0.62, 0.52, 0.34), (0.55, 0.44, 0.27), (0.68, 0.60, 0.44)])), True)
                    s.rotation_euler = (math.radians(-90), 0, 0)
                    s.location = (x + r.uniform(-0.01, 0.01), 0.05 + r.uniform(0, 0.05), 0.12 + k * 0.34 + rr + j * 0.065)
            x += r.uniform(0.085, 0.16)
    # sloped desk, a closed manuscript on it
    dx, dy = 2.05, 2.15
    tp = C.box_mesh("DeskTop", (0.95, 0.62, 0.045), (0, 0, 0), oak)
    C.bevel(tp, 0.008)
    tp.location = (dx, dy, 0.64)
    tp.rotation_euler = (math.radians(-14), 0, 0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            C.box_mesh("DeskLeg%d%d" % (sx, sy), (0.07, 0.07, 0.60), (dx + sx * 0.40, dy + sy * 0.24, 0.30), oak)
    for sy in (-1, 1):
        C.box_mesh("DeskRail%d" % sy, (0.8, 0.04, 0.08), (dx, dy + sy * 0.24, 0.18), oak)
    bk = KP.book("Manuscript", W=0.24, H=0.32, T=0.065, cover=C.M("tack", tint=(0.42, 0.17, 0.08)), corners=C.M("brass"), bands=3, salt=1740)
    bk.location = (dx + 0.02, dy + 0.02, 0.665)
    bk.rotation_euler = (math.radians(-14), 0, math.radians(8))
    C.light("day", sun_turn=-14.0, photo=False, elev=37.0)
    sc.area("SkyIn", (3.0, 6.3, 2.2), (3.0, 1.5, 0.0), 260.0, (0.85, 0.92, 1.0), (1.3, 1.5))
    V3.rainbow_spot("Rainbow", (2.75, 4.2, 2.8), (2.72, 2.35, 0.0), 2600.0, width=0.115, length=0.26, roll=62.0)
    C.haze(0.02, (1.0, 0.97, 0.9), 0.55, box=((0.05, 0.45, 0.05), (5.95, 4.95, 3.3)))
    sc.cam("table", CAM, TARGET, P0 + Vector((0, 0.01, 0.06)), 4.5)


sc.run("F14", "s_f14", EXPOSURE, build)
