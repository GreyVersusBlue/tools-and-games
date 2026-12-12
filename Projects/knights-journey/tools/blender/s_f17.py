"""S-F17: The Bench Nobody Sits On. Set: great-hall. Light: overcast. Lens: normal.
At bench height down the south side of the empty hall: one bench pulled a
little apart from the rest, a small cracked bronze hand mirror lying on it
in focus; grey daylight through open shutters; long empty tables with
crumbs; faded plain tapestries; the cold hearth; an overturned cup."""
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

EXPOSURE = 0.9
BN = Vector((4.6, 1.75, 0.0))
BZ = 0.452
CAM = (3.1, 1.05, 1.10)
TARGET = (6.6, 2.55, 0.16)


def mirror(name):
    br = C.M("bronze", tarnish=0.05).copy()
    disc = C.lathe(name + "_disc", [(0, 0), (0.092, 0), (0.096, 0.004), (0.096, 0.010), (0.090, 0.011), (0.087, 0.0075), (0, 0.0075)], 64, br, True)
    ring = C.lathe(name + "_rim", [(0.087, 0.004), (0.098, 0.002), (0.100, 0.008), (0.094, 0.0125), (0.087, 0.008)], 64, C.M("bronze", tarnish=0.8), True)
    hd = C.lathe(name + "_handle", [(0, 0), (0.009, 0), (0.011, 0.03), (0.008, 0.05), (0.012, 0.085), (0.010, 0.115), (0, 0.12)], 20, C.M("oak", age="dark", scale=4.0), True)
    hd.rotation_euler = (0, math.radians(90), 0)
    hd.location = (0.095, 0, 0.010)
    dk = C.M("dark", colour=(0.004, 0.003, 0.002))
    main = [(-0.086, -0.020), (-0.055, -0.012), (-0.040, -0.024), (-0.012, -0.004), (0.004, -0.010), (0.028, 0.016), (0.046, 0.012), (0.064, 0.056)]
    ck = [KP.strip(name + "_c0", [(x, y, 0.0078) for x, y in main], 0.0016, 0.0003, dk, up=(0.3, 1, 0), smooth=False),
          KP.strip(name + "_c1", [(-0.012, -0.004, 0.0078), (-0.004, 0.026, 0.0078), (-0.016, 0.046, 0.0078), (-0.006, 0.084, 0.0078)], 0.0011, 0.0003, dk, up=(1, 0, 0), smooth=False),
          KP.strip(name + "_c2", [(0.028, 0.016, 0.0078), (0.040, -0.016, 0.0078), (0.034, -0.040, 0.0078)], 0.0009, 0.0003, dk, up=(1, 0, 0), smooth=False)]
    return KP.group(name + "G", [disc, ring, hd] + ck)


def build():
    V2.install()
    P = N.great_hall(hearth=True)
    for o in list(bpy.data.objects):
        if o.name.startswith("LBench0_-1"):
            o.location.x += 1.2
    bn = KD.bench("LoneBench", length=1.7, h=0.45, salt=1810)
    bn.location = BN
    bn.rotation_euler = (0, 0, math.radians(-9))
    mg = mirror("Mirror")
    mg.location = (BN.x - 0.30, BN.y + 0.03, BZ)
    mg.rotation_euler = (0, 0, math.radians(-28))
    mg.scale = (1.15,) * 3
    KM.place("wooden_bowl_01", (6.4, 3.1, 0.765), 0.0, 0.8)
    cp = C.lathe("Cup", [(0, 0), (0.032, 0), (0.04, 0.09), (0.036, 0.09), (0.028, 0.01), (0, 0.01)], 24, C.M("oak", age="worn", scale=4.0), True)
    cp.location = (5.7, 2.95, 0.80)
    cp.rotation_euler = (math.radians(90), 0, math.radians(30))
    r = C.rng(1811)
    for k in range(70):
        cr = C.box_mesh("Crumb%d" % k, (0.010, 0.008, 0.006), (r.uniform(4, 9), 3.0 + r.uniform(-0.25, 0.4), 0.764), C.M("bread"))
    C.box_mesh("SkyPanel", (1.2, 0.05, 1.7), (7.4, 0.02, 3.2), sc.glow_mat((0.62, 0.67, 0.74), 1.6))
    for s in (-1, 1):
        sh = KD.shutter("SShutter%d" % s, 0.6, 1.7)
        sh.location = (7.4 + s * 0.6, 0.06, 2.35)
        sh.rotation_euler = (0, 0, math.radians(20) if s > 0 else math.radians(160))
    C.light("overcast", sun_turn=180.0, photo=False)
    sc.area("SkyGrey", (7.2, 0.3, 3.2), (5.2, 3.0, 0.0), 260.0, (0.84, 0.88, 0.95), (1.2, 1.7))
    sc.area("WestDoor", (0.4, 4.5, 2.0), (6.0, 3.0, 0.4), 120.0, (0.82, 0.87, 0.95), (2.0, 2.6))
    ov = sc.area("HallFill", (12.0, 5.0, 6.2), (12.0, 5.0, 0.0), 260.0, (0.84, 0.88, 0.95), (18.0, 7.0))
    ov.visible_glossy = True          # the mirror shows only this soft grey
    sc.room_haze(0.004, (0.85, 0.87, 0.9), 0.3, 0, P["X1"], 0, P["Y1"], P["H"])
    sc.cam("normal", CAM, TARGET, mg.location, 4.0)


sc.run("F17", "s_f17", EXPOSURE, build)
