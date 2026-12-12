"""S-E14: The Silver Medallion. Set: great-hall. Light: night-torch. Lens: wide.
From the entrance end of the empty great hall down between the long
tables set with many burning beeswax candles, to the raised high table
where the silver medallion on its ribbon rests on a velvet cushion;
woodland tapestries, the big hearth glowing at the side, pewter cups and
bread trenchers left on the tables."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_models as KM
import kit_v2 as V2
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import new_b4 as N

EXPOSURE = 0.5
CAM = (1.0, 5.0, 1.75)
TARGET = (22.5, 5.0, 1.1)


def build():
    V2.install()
    P = N.great_hall(hearth=True)
    r = C.rng(1010)
    for t, y in enumerate((3.2, 6.8)):
        for k in range(26):
            x = 3.4 + k * 0.52
            cd = KD.candle("C%d_%d" % (t, k), h=r.uniform(0.12, 0.22), lit=True, holder=("iron", "pewter")[k % 2], salt=1011 + t * 40 + k,
                           glow=0.9)
            cd.location = (x, y + r.uniform(-0.12, 0.12), 0.76)
            if k % 3 == 0:
                cp = KD.pewter_cup("Cup%d_%d" % (t, k), salt=1100 + k)
                cp.location = (x + 0.2, y + (0.3 if t else -0.3), 0.76)
            if k % 4 == 1:
                tr = KD.bread_heel("Trencher%d_%d" % (t, k), salt=1150 + k)
                tr.scale = (1.4, 1.4, 0.5)
                tr.location = (x - 0.15, y + (-0.28 if t else 0.28), 0.76)
    for k in range(9):
        cd = KD.candle("HC%d" % k, h=0.24, lit=True, salt=1200 + k, glow=0.9)
        cd.location = (P["X1"] - 1.75, 2.6 + k * 0.6, 1.18)
    cu = C.box_mesh("Cushion", (0.36, 0.36, 0.08), (P["X1"] - 1.75, 5.0, 1.22), C.M("wool", colour=(0.20, 0.03, 0.04)))
    C.bevel(cu, 0.035, 3)
    md = KP.silver_medallion("Medallion", ribbon=True)
    md.location = (P["X1"] - 1.75, 5.0, 1.265)
    md.scale = (1.4, 1.4, 1.4)
    C.fire_light("HearthFire", (12.0, 0.6, 0.5), 300.0, 0.4, (1.0, 0.45, 0.15))
    for k in range(4):
        C.flame_mesh("HFlame%d" % k, (11.4 + k * 0.4, 0.5, 0.15), height=0.35, width=0.08, strength=3.0)
    C.light("night-torch", sun_turn=0.0, photo=False)
    for k in range(4):
        tc = KD.wall_torch("WTorch%d" % k, lit=True, glow=1.0, salt=1220 + k)
        tc.location = (4.0 + k * 5.0, P["Y1"] - 0.05, 2.6)
        tc.rotation_euler = (0, 0, math.radians(180))
    sc.room_haze(0.006, (0.95, 0.85, 0.7), 0.4, 0, P["X1"], 0, P["Y1"], P["H"])
    sc.cam("wide", CAM, TARGET, (12.0, 5.0, 1.0), 8.0)


sc.run("E14", "s_e14", EXPOSURE, build)
