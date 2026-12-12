"""S-H1: Torches About to Be Lit. Set: messenger-ways. Light: moon. Lens: long.
At ground level in the small stone yard: the worn leather messenger bag
on damp cobbles, its strap trailing, sharp; behind it, soft, a row of
five unlit torches in iron brackets along the far wall and, at the end,
one just lit. Cold moonlight over everything, the first warm light on the
bag; a stone arch at the left, crates at the right."""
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

import kit_v4 as V4

EXPOSURE = 1.3
CAM = (0.0, 0.0, 0.26)
TARGET = (0.0, 10.0, 0.62)
YW = 9.6
BAG = Vector((-0.05, 3.7, 0.0))


def build():
    V2.install()
    st = V3.rock(tint=(0.94, 0.97, 1.0), val=1.1)
    fn = V3.plane_fn((0, YW, 0), (1, 0, 0), (0, 1, 0))
    AC, R, AZ = -1.62, 0.42, 1.0
    V4.wall("Far", fn, -4.2, 4.2, 0, 3.6, [(AC - R, 0, AC + R, AZ + R + 0.02)], st, salt=201, row=(0.15, 0.24), run=(0.22, 0.5))
    V4.arch("ExitArch", fn, AC, AZ, R, thick=0.20, n=9, salt=203, proud=0.035)
    C.box_mesh("Beyond", (3, 0.2, 3), (AC, YW + 3.0, 1.5), C.M("dark", colour=(0.02, 0.025, 0.04)))
    V4.wall("Left", V3.plane_fn((-3.3, 0, 0), (0, 1, 0), (-1, 0, 0)), 0, YW, 0, 3.6, (), st, salt=205)
    V4.wall("Right", V3.plane_fn((3.3, 0, 0), (0, 1, 0), (1, 0, 0)), 0, YW, 0, 3.6, (), st, salt=207)
    C.box_mesh("Bed", (12, 16, 0.1), (0, 5, -0.07), C.M("packed_earth", scale=0.5, val=0.3))
    sc.cobble_field("Cobbles", -2.6, 2.6, 1.3, YW, pitch=0.12, salt=209, wet=0.45)
    bg = KP.worn_travel_bag("Bag", strap="slack")
    bg.location = BAG + Vector((0, 0, 0.028))
    bg.rotation_euler = (math.radians(-6), 0, math.radians(-14))
    bg.scale = (1.15, 1.15, 1.15)
    # the strap trails toward the camera over the stones
    q = [BAG + Vector(p) for p in ((0.17, 0.0, 0.16), (0.235, -0.03, 0.10), (0.27, -0.10, 0.045), (0.36, -0.26, 0.036), (0.27, -0.46, 0.034), (0.05, -0.52, 0.036), (-0.12, -0.66, 0.034))]
    KP.strip("TrailStrap", KP.catmull(q, 9), 0.030, 0.0045, C.M("worn_leather", tint=(0.24, 0.12, 0.055)), up=(0, 0, 1))
    for k in range(6):
        lit = k == 5
        t = KD.wall_torch("Torch%d" % k, lit=lit, glow=0.28, salt=210 + k)
        t.location = (-0.78 + 0.50 * k, YW - 0.02, 1.08)
    for k, (sz, loc, rz) in enumerate((((0.62, 0.48, 0.42), (1.62, 7.6, 0.02), 8), ((0.52, 0.42, 0.36), (1.70, 7.62, 0.44), -10), ((0.50, 0.42, 0.34), (1.15, 8.0, 0.02), 22))):
        c = KD.crate("Crate%d" % k, size=sz, salt=220 + k, rope=True, seal=False)
        c.location = loc
        c.rotation_euler = (0, 0, math.radians(rz))
    C.light("moon", sun_turn=-60.0, photo=False)
    C.sun_lamp(-128.0, 40.0, energy=0.9, colour=(0.55, 0.70, 1.0), angle=0.6, name="MoonKey")
    sc.area("MoonSoft", (-2.0, 2.0, 6.0), (0, 8, 0.9), 260.0, (0.46, 0.62, 1.0), (4, 4))
    sc.spot("FirstWarm", (1.9, 8.6, 1.9), tuple(BAG + Vector((0.05, 0, 0.12))), 420.0, (1.0, 0.50, 0.20), angle=14.0, blend=0.9, soft=0.12)
    sc.area("WarmKiss", (1.7, 2.6, 0.9), tuple(BAG + Vector((0, 0, 0.12))), 16.0, (1.0, 0.52, 0.22), (0.3, 0.3))
    C.haze(0.010, (0.75, 0.82, 1.0), 0.4, box=((-3.2, 5.0, 0.05), (3.2, YW - 0.02, 3.5)))
    sc.cam("long", CAM, TARGET, tuple(BAG + Vector((0, -0.05, 0.12))), 8.0)


sc.run("H1", "s_h1", EXPOSURE, build)
