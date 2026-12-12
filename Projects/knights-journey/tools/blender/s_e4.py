"""S-E4: The Courtyard After the Trials. Set: courtyard. Light: day. Lens: wide.
Low and wide at the centre of the swept courtyard on a clear morning:
empty tiered stands down both sides hung with plain bunting, tall plain
banners above the walls; on a bench in the middle ground a polished open
helm, a blank round wooden shield, a sheathed sword laid flat and a
wreath of oak leaves; a saddle and blanket on a rail; a few petals."""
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
from sets import courtyard as CY
from sets import new_b4 as N

EXPOSURE = -1.75
BENCH = Vector((0.5, 6.5, 0.0))
CAM = (0.1, 2.75, 1.45)
TARGET = (0.6, 12.0, 2.0)


def build():
    V2.install()
    CY.build()
    cl = [(0.05, 0.12, 0.42), (0.50, 0.10, 0.06), (0.62, 0.48, 0.10)]
    e = N.stand("StandE", -6.0, 6.0, 0.0, depth=3.6, tiers=4, facing=-1, cloth=cl)
    e.rotation_euler = (0, 0, math.radians(-90))
    e.location = (5.9, 11.0, 0)
    w = N.stand("StandW", -6.0, 6.0, 0.0, depth=3.6, tiers=4, facing=-1, cloth=cl)
    w.rotation_euler = (0, 0, math.radians(90))
    w.location = (-6.6, 11.0, 0)
    for k in range(6):
        N.pennant("WallBan%d" % k, (-12.5 + k * 5.0, 30.6), 3.9, N.PENNANT_COLS[k % 5], wind=(1, -0.2, 0), L=3.6, W=1.1,
                  salt=900 + k, z0=CY.WALL_H)
    for k, x in enumerate((-15.6, 15.6)):
        for j in range(2):
            N.pennant("SideBan%d_%d" % (k, j), (x, 8.0 + j * 10.0), 5.0, N.PENNANT_COLS[(k * 2 + j + 1) % 5], wind=(1, -0.2, 0),
                      salt=910 + k * 2 + j, z0=CY.WALL_H)
    bn = KD.bench("Bench", length=1.9, h=0.5, salt=920)
    bn.location = BENCH
    top = 0.5
    hm = sc.nasal_helm("Helm", salt=921, steel=C.M("steel", kind="polished"))
    hm.location = (BENCH.x - 0.68, BENCH.y, top)
    hm.rotation_euler = (0, 0, math.radians(-25))
    # the shield leans on the bench front, face out
    sh = KP.barrel_lid_shield("Shield")
    sh.rotation_euler = (math.radians(74 - 180), 0, math.radians(8))
    sc.sit_on(sh, 0.0, (BENCH.x + 0.78, BENCH.y - 0.32))
    sw = sc.flat_sword("Sword", salt=922)
    sw.location = (BENCH.x - 0.16, BENCH.y - 0.06, top)
    sw.rotation_euler = (0, 0, math.radians(3))
    wr = sc.wreath("Wreath", salt=923)
    wr.location = (BENCH.x - 0.3, BENCH.y - 0.02, top + 0.01)
    wr.rotation_euler = (math.radians(12), 0, 0)
    oak = C.M("oak", age="worn")
    for s in (-1, 1):
        C.box_mesh("SRailLeg%d" % s, (0.1, 0.1, 1.0), (3.5, 7.2 + s * 0.6, 0.5), oak)
    C.box_mesh("SRail", (0.12, 1.4, 0.12), (3.5, 7.2, 1.04), oak)
    bl = KP.embroidered_saddle_blanket("Blanket")
    bl.rotation_euler = (0, 0, math.radians(90))
    sc.sit_on(bl, 1.1, (3.5, 7.2))
    sd = sc.saddle("Saddle", salt=924)
    sd.rotation_euler = (0, 0, math.radians(90))
    sd.location = (3.5, 7.2, 1.15)
    r = C.rng(925)
    pm = C.M("painted_cloth", colour=(0.85, 0.50, 0.54))
    for k in range(110):
        x, y = BENCH.x + r.uniform(-2.6, 2.6), BENCH.y + r.uniform(-2.0, 2.5)
        p = C.box_mesh("Petal%d" % k, (0.030, 0.020, 0.0015), (0, 0, 0), pm)
        p.location = (x, y, 0.018)
        p.rotation_euler = (r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), r.uniform(0, 6.28))
    C.light("day", sun_turn=128.0, photo=False, elev=54.0)
    sc.cloudy_sky((0.55, 0.70, 0.90), (0.14, 0.32, 0.66), (0.93, 0.94, 0.96), cover=0.42, scale=2.4, seed=7.7)
    sc.cam("wide", CAM, TARGET, BENCH + Vector((0, 0, 0.5)), 8.0)


sc.run("E4", "s_e4", EXPOSURE, build)
