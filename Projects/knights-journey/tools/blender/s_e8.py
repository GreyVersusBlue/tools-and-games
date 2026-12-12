"""S-E8: The Village Before the Night. Set: village. Light: moon. Lens: wide.
At the lane mouth looking onto the empty square under a pale moon: round
barrel-lid shields leaning on the stone well, staves and hay forks across
a cart, dark lanes between shuttered thatched cottages, sleeping dogs by
a hedge, the post mill dark on its hill, herbs left on the well edge."""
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

EXPOSURE = 2.2
CAM = (2.4, -8.2, 1.5)
TARGET = (-0.4, 2.0, 1.15)


def build():
    V2.install()
    N.village(lit=False, mill=True)
    for k, a in enumerate((-38, 6, 48)):
        sh = KP.barrel_lid_shield("LidShield%d" % k, salt=930 + k)
        rad = math.radians(a - 90)
        sh.rotation_euler = (math.radians(75), 0, rad + math.pi / 2)
        sc.sit_on(sh, 0.0, (1.08 * math.cos(rad), 1.08 * math.sin(rad)))
    hb = KP.dried_herb_bundle("Herbs")
    hb.location = (-0.45, -0.55, 0.8)
    hb.rotation_euler = (0, 0, 0.8)
    wg = KD.wagon("Cart", salt=935, cover=False)
    wg.location = (-4.2, -2.2, 0)
    wg.rotation_euler = (0, 0, math.radians(20))
    for k in range(3):
        qs = KP.villagers_quarterstaff("Staff%d" % k, salt=936 + k)
        qs.location = (-5.1 + k * 0.12, -2.8 + k * 0.2, 1.35 + k * 0.03)
        qs.rotation_euler = (0, math.radians(-8), math.radians(25 + k * 4))
    for k in range(2):
        pf = KD.pitchfork("Fork%d" % k)
        pf.location = (-4.4 + k * 0.3, -1.6, 1.4)
        pf.rotation_euler = (0, math.radians(-14), math.radians(15 + k * 10))
    V2.hedge("Hedge", [(3.9, -2.4, 0), (8.4, -4.2, 0)], h=1.15, salt=940, colour=(0.05, 0.10, 0.03))
    V2.dog("DogA", (3.0, -4.4, 0.0), 0.5)
    V2.dog("DogB", (4.3, -3.9, 0.0), 2.7, (0.06, 0.05, 0.042))
    V2.verge((2.6, 9.0, -5.5, -2.4), 260, 941)
    V2.verge((-12, 12, 9.0, 12.0), 200, 942)
    C.light("moon", sun_turn=150.0, photo=False)
    C.sun_lamp(143.0, 33.0, energy=1.3, colour=(0.66, 0.78, 1.0), name="MoonKey")
    sc.cloudy_sky((0.012, 0.018, 0.036), (0.002, 0.004, 0.013), (0.026, 0.033, 0.052), cover=0.45, scale=2.0, seed=2.0)
    C.haze(0.010, (0.55, 0.64, 0.85), 0.3, box=((-70, 10, 0.05), (70, 80, 4.0)))
    sc.cam("wide", CAM, TARGET, (0, 0, 0.6), 8.0)


sc.run("E8", "s_e8", EXPOSURE, build)
