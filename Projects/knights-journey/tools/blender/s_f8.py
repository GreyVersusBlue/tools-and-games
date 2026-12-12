"""S-F8: Bread on the Stump. Set: village-edge. Light: day. Lens: long.
Low beside a dirt road with an 85 mm lens: a willow basket of round
loaves and a wedge of cheese beside a sheathed plain sword laid flat on
an old split oak stump, sharp; the road receding into soft green fields
and trees, a small ox cart far down it; wildflowers on the verge, a
hedgerow, a worn green cloak over a fence post."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_v2 as V2
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import village_edge as VE

EXPOSURE = -0.75
STUMP = Vector((0.25, 4.4, 0.0))
SH = 0.56
CAM = (0.75, 0.95, 1.0)
TARGET = (-0.15, 6.6, 0.48)


def build():
    V2.install()
    VE.build(dry=False, crop=False)
    for o in list(bpy.data.objects):
        if o.name.startswith(("SFPost", "SFRail", "Mill", "Stock", "Bar", "Edge")):
            bpy.data.objects.remove(o, do_unlink=True)
    VE.fence(x=1.12, y0=9.0, n=24)
    st = V2.stump("Stump", R=0.36, H=SH, salt=3)
    st.location = STUMP
    for k in range(14):
        V2.piece("moss_01", k, (STUMP.x + 0.41 * math.cos(k * 0.9 + 3.3), STUMP.y + 0.41 * math.sin(k * 0.9 + 3.3), 0.06 + 0.02 * (k % 5)), k, 3.0)
    top = STUMP + Vector((0, 0, SH))
    KM.place("wicker_basket_01", (top.x - 0.02, top.y + 0.10, top.z), 0.15, 1.02)
    for k, (dx, dy, dz, rz) in enumerate(((-0.095, 0.10, 0.062, 0.3), (0.055, 0.14, 0.062, 1.4), (-0.015, 0.07, 0.108, 2.2))):
        lf = KP.loaf("Loaf%d" % k, R=0.074, H=0.072, salt=1467 + k)
        lf.location = (top.x + dx, top.y + dy, top.z + dz)
        lf.rotation_euler = (0.08 * k, 0.1, rz)
    a, n = math.radians(46), 14
    vs = [(0, 0, 0)] + [(0.115 * math.cos(a * i / n), 0.115 * math.sin(a * i / n), 0) for i in range(n + 1)]
    m = len(vs)
    vs += [(x, y, 0.055) for x, y, z in vs]
    fs = [tuple(range(m))[::-1], tuple(range(m, 2 * m))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)]
    ch = C.mesh_object("Cheese", vs, fs, C.M("beeswax", colour=(0.80, 0.56, 0.20)))
    C.bevel(ch, 0.004, 3)
    ch.location = (top.x + 0.065, top.y - 0.01, top.z + 0.085)
    ch.rotation_euler = (math.radians(8), math.radians(-14), math.radians(60))
    sw = sc.flat_sword("Sword", salt=1470)
    sw.location = (top.x - 0.17, top.y - 0.17, top.z + 0.002)
    sw.rotation_euler = (0, 0, math.radians(5))
    sw.scale = (0.80, 0.95, 1.1)
    # flowers and long grass along the verge; a hedgerow across the lane
    off = lambda x, y: (x - STUMP.x) ** 2 + (y - STUMP.y) ** 2 < 0.22 or -2.8 < x < -0.35
    V2.verge((-0.4, 4.5, 4.1, 11.0), 1500, 1471, flowers=0.22, avoid=off)
    V2.verge((-0.4, 1.5, 11.0, 30.0), 900, 1472, flowers=0.35, avoid=off)
    V2.verge((-6.0, -2.7, 5.0, 30.0), 1000, 1473, flowers=0.2, avoid=off)
    r = C.rng(1474)
    for k in range(240):
        x, y = -0.25 + r.uniform(0, 1.7), 5.2 + 22 * r.uniform(0, 1) ** 1.5
        V2.piece("periwinkle_plant", k, (x, y, 0), r.uniform(0, 6.28), r.uniform(0.6, 0.95))
    V2.hedge("Hedge", [(-4.4, 9.0, 0), (-4.7, 46.0, 0)], h=1.5, w=1.2, salt=1480)
    V2.woods(-26, -7, 40, 75, 16, (8, 13), 1481)
    V2.woods(5, 24, 34, 75, 16, (8, 13), 1482)
    wg = KD.wagon("OxCart", salt=1495, cover=False)
    wg.location = (-1.2, 58.0, 0)
    wg.rotation_euler = (0, 0, math.radians(90))
    ox = KF.horse("Ox", coat="bay", height=1.35, head_down=0.7)
    ox.location = (-1.2, 62.2, 0)
    ox.rotation_euler = (0, 0, math.radians(90))
    sc.cloak_on_peg("Cloak", (1.02, 11.62, 1.22), colour=(0.035, 0.07, 0.025), length=0.95, salt=1496)
    C.light("day", sun_turn=232.0, photo=False, elev=40.0)
    sc.cloudy_sky((0.60, 0.74, 0.90), (0.20, 0.40, 0.72), (0.95, 0.95, 0.96), cover=0.42, scale=2.4, seed=1.3, top=0.3)
    sc.cam("long", CAM, TARGET, top + Vector((0, -0.08, 0.05)), 5.6)


sc.run("F8", "s_f8", EXPOSURE, build)
