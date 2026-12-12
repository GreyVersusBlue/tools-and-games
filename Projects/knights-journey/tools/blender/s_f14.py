"""S-F14: A Prism on the Stone. Set: library. Light: day. Lens: table.
Final redo. Close over the worn window sill: the round silver medallion with
its small faceted rock crystal leans on a rolled scroll and looks into the
morning sun, its fine chain trailing over the stone. The only colour is the
light the crystal throws: sunlight traced through the modelled facets, one
refractive index each for red, gold and green, gathered on the sill. Beyond,
soft: the library floor, a sloped desk with a closed manuscript, shelves of
scrolls."""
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
import kit_b6 as B6
import sc

from sets import new_b4 as N

EXPOSURE = -0.45
GLINT = 75.0
P0 = Vector((3.16, 5.16, 0.957))
CAM = (3.200, 5.505, 1.105)
TARGET = (3.187, 5.16, 0.966)
TILT, SIZE, SROLL = math.radians(82), 1.25, 0.015
SUN = Vector((math.sin(math.radians(-14)) * math.cos(math.radians(37)), math.cos(math.radians(-14)) * math.cos(math.radians(37)), math.sin(math.radians(37))))


def medallion():
    """The batch 3 prop model, leaning on a scroll with its face to the sun.
    Its own chain lies flat, so that is swapped for one draped here."""
    g = KP.crystal_prism_medallion("Medal")
    for o in [o for o in bpy.data.objects if o.name.startswith("Medal_link")]:
        bpy.data.objects.remove(o)
    from mathutils import Matrix
    R = Matrix.Rotation(-TILT, 3, "X") @ Matrix.Rotation(math.pi, 3, "Z")
    g.scale = (SIZE,) * 3
    g.rotation_euler = R.to_euler()
    up = R @ Vector((0, -1, 0)) * -1
    r = 0.023 * SIZE
    g.location = P0 + up * r + Vector((0, 0, 0.0005))
    top = g.location + up * (r + 0.0055 * SIZE)
    # scroll tangent to the sill and to the medallion's back
    back = SROLL / math.tan(TILT / 2) + 0.0005
    s = C.lathe("PropScroll", [(0.006, 0), (SROLL, 0), (SROLL, 0.17), (0.006, 0.17), (0.005, 0.02)], 40, C.M("paper", ink=False, tone=(0.24, 0.165, 0.085)), True)
    s.rotation_euler = (0, math.radians(90), 0)
    s.location = P0 + Vector((-0.075, -back, SROLL))
    for x in (0.134, 0.140):
        KP.wire("Tie%d" % int(x * 1000), [(P0.x - 0.075 + x, P0.y - back + (SROLL + 0.001) * math.cos(a), P0.z + SROLL + (SROLL + 0.001) * math.sin(a)) for a in
                                          [k / 24 * 2 * math.pi for k in range(24)]], 0.0012, C.M("tack"), cyclic=True)
    z = P0.z + 0.0022
    yb = P0.y - back
    ag = C.M("silver", tarnish=0.35)
    B6.chain("ChainA", [top, top + Vector((0.006, -0.006, 0.0035)), (P0.x + 0.022, yb - 0.008, P0.z + 2 * SROLL + 0.002), (P0.x + 0.034, yb - 0.023, P0.z + SROLL), (P0.x + 0.046, yb - 0.026, z),
                        (P0.x + 0.090, yb - 0.024, z), (P0.x + 0.132, yb - 0.004, z), (P0.x + 0.138, P0.y + 0.030, z), (P0.x + 0.126, P0.y + 0.050, z),
                        (P0.x + 0.098, P0.y + 0.034, z), (P0.x + 0.072, P0.y + 0.050, z), (P0.x + 0.082, P0.y + 0.078, z), (P0.x + 0.112, P0.y + 0.076, z)], ag)
    return g




def build():
    V2.install()
    N.library()
    for o in [o.name for o in bpy.data.objects if o.name.startswith(("Shelf", "Book")) and o.parent is None]:
        sc.drop(o)
    # worn sill of three slabs, the bottom of the frame
    V3.blocks("Sill", [((2.63, 5.45, 0.905), (0.26, 0.47, 0.05)), ((3.11, 5.45, 0.905), (0.215, 0.47, 0.051)), ((3.49, 5.45, 0.905), (0.155, 0.47, 0.05))],
              V3.rock(tint=(1.0, 0.95, 0.88), val=1.0, vary=0.12, scale=1.6), salt=3, rough=0.003, r=0.02)
    sill = bpy.data.objects["Sill"]
    medallion()
    bpy.context.view_layer.update()
    gem = next(o for o in bpy.data.objects if o.name.startswith("Medal_gem"))
    box = (2.95, 3.40, 5.10, 5.50)
    gl = B6.gem_glints(gem, SUN, P0.z, box)
    m = sill.data.materials[0].copy()
    sill.data.materials[0] = m
    B6.light_map(m, gl, box, GLINT)
    # the edge of the wall above keeps the sun off the near sill; the medallion sits just inside the light
    t = 1.25
    e = P0 + Vector((0, 0.010, 0)) + SUN * t
    card = C.box_mesh("HeadShade", (3.0, 0.9, 0.02), (e.x, e.y + 0.45, e.z), C.M("oak"))
    card.visible_camera = card.visible_diffuse = card.visible_glossy = card.visible_transmission = False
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
    sc.area("SkyIn", (3.0, 6.3, 2.2), (3.0, 1.5, 0.0), 120.0, (0.85, 0.92, 1.0), (1.3, 1.5))
    C.haze(0.02, (1.0, 0.97, 0.9), 0.55, box=((0.05, 0.45, 0.05), (5.95, 4.95, 3.3)))
    sc.cam("table", CAM, TARGET, P0 + Vector((0, 0.0, 0.024)), 8.0)


sc.run("F14", "s_f14", EXPOSURE, build)
