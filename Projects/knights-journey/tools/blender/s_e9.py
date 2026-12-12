"""S-E9: Torches in the Square. Set: village. Light: night-torch. Lens: normal.
At the edge of the square: a plain trestle table at its centre with
round loaves, a grain sack, a clay jug and wooden cups, a rolled
proposal tied with cord; iron torch poles burning round it; a ring of
benches waiting; the well, the dark cottages and the mill beyond."""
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
from sets import new_b4 as N

EXPOSURE = 0.7
T = Vector((0.2, -4.4, 0.0))
CAM = (1.9, -9.6, 1.65)
TARGET = (0.1, -2.6, 0.95)


def build():
    V2.install()
    N.village(lit=True, mill=True)
    tb = KD.table("Table", L=2.2, W=0.85, H=0.76, salt=950)
    tb.location = T
    th = 0.76
    for k in range(6):
        lf = KP.loaf("Loaf%d" % k, R=0.10, H=0.085, salt=951 + k)
        lf.location = (T.x - 0.82 + (k % 4) * 0.21, T.y + 0.02 + (k % 2) * 0.16, th + (0.075 if k > 3 else 0.0))
    gs = KP.grain_sack("GrainSack")
    gs.location = (T.x + 0.72, T.y + 0.08, th)
    gs.scale = (0.85, 0.85, 0.85)
    jg = KD.clay_jug("Jug", salt=956)
    jg.location = (T.x + 0.12, T.y + 0.16, th)
    for k in range(4):
        cp = C.lathe("Cup%d" % k, [(0, 0), (0.034, 0), (0.04, 0.09), (0.036, 0.09), (0.030, 0.008), (0, 0.008)], 24,
                     C.M("oak", age="worn", scale=4.0), True)
        cp.location = (T.x + 0.22 + k * 0.10, T.y - 0.24 + (k % 2) * 0.08, th)
    sr = KP.rolled_scroll("Proposal", L=0.34, turns=7.0, tone=(0.66, 0.54, 0.34), tie="cord", salt=957, r_core=0.008)
    sr.location = (T.x - 0.25, T.y - 0.32, th)
    sr.rotation_euler = (0, 0, math.radians(8))
    for k, (dx, dy) in enumerate(((-2.9, 0.9), (-1.3, 2.6), (1.5, 2.6), (3.0, 0.8), (-3.3, -1.6))):
        sc.torch_pole("TorchPole%d" % k, (T.x + dx, T.y + dy), h=2.0, glow=4.0)
    for k, (dx, dy, rz) in enumerate(((-2.0, 0.2, 80), (-0.9, 1.5, 12), (1.0, 1.5, -10), (2.1, 0.2, 98), (-1.5, -1.5, -28))):
        bn = KD.bench("Bench%d" % k, length=1.6, salt=958 + k)
        bn.location = (T.x + dx, T.y + dy, 0)
        bn.rotation_euler = (0, 0, math.radians(rz))
    C.light("night-torch", sun_turn=0.0, photo=False)
    C.sun_lamp(150.0, 40.0, energy=0.05, colour=(0.6, 0.7, 1.0), name="Moon")
    sc.cloudy_sky((0.018, 0.026, 0.055), (0.004, 0.008, 0.022), (0.03, 0.038, 0.06), cover=0.45, scale=2.0, seed=5.0)
    sc.cam("normal", CAM, TARGET, T + Vector((0, 0, th)), 4.0)


sc.run("E9", "s_e9", EXPOSURE, build)
