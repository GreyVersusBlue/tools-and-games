"""S-F15: The Polished Shadow. Set: great-hall. Light: moon. Lens: wide.
At floor level from the far end of the empty long hall: a polished helm
and a mail shirt on a wooden T-stand glowing silver in a bar of moonlight
from one open shutter, its long shadow stretching across the rushes into
the dark; benches pushed under the tables, embers in the wide hearth,
plain tapestries in shadow."""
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

EXPOSURE = 2.4
STAND = Vector((6.6, 5.45, 0.0))
CAM = (3.4, 3.6, 0.55)
TARGET = (10.5, 4.95, 0.88)


def build():
    V2.install()
    P = N.great_hall(hearth=True)
    for n in ("LongTable0", "LBench0_-1", "LBench0_1"):
        o = bpy.data.objects[n]
        o.location.x = 17.2
        o.scale.x = 0.5
    C.box_mesh("WinOpen", (1.0, 0.95, 1.6), (1.9, P["Y1"] + 0.45, 3.0), C.M("dark", colour=(0.05, 0.07, 0.12)))
    sh = KD.shutter("NShutter", 1.0, 1.6)
    sh.location = (2.4, P["Y1"] - 0.03, 2.2)
    sh.rotation_euler = (0, 0, math.radians(-150))
    hb = sc.hung_hauberk("Hauberk", salt=1750)
    hb.location = STAND
    hb.rotation_euler = (0, 0, math.radians(-76))
    hm = sc.nasal_helm("Helm", salt=1751, steel=C.M("steel", kind="polished"))
    hm.location = (STAND.x, STAND.y, 1.60)
    hm.rotation_euler = (0, 0, math.radians(-76))
    C.fire_light("Embers", (12.0, 0.6, 0.3), 60.0, 0.4, (1.0, 0.32, 0.08)).visible_camera = False
    r = C.rng(1752)
    for k in range(40):
        e = C.box_mesh("Ember%d" % k, (0.09, 0.07, 0.05), (0, 0, 0), sc.glow_mat((1.0, 0.16 + 0.1 * (k % 3), 0.02), 0.5 + 0.6 * (k % 4)) if k % 2 else C.M("charcoal") if False else C.M("dark", colour=(0.015, 0.012, 0.01)))
        e.location = (12.0 + r.uniform(-0.8, 0.8), 0.6 + r.uniform(-0.2, 0.25), 0.04 + r.uniform(0, 0.06))
        e.rotation_euler = (r.uniform(0, 3), r.uniform(0, 3), r.uniform(0, 3))
    C.light("moon", sun_turn=0.0, photo=False)
    # a low bar of moonlight: long shadow of the stand across bare floor
    sc.spot("MoonBar", (0.5, 8.6, 3.35), tuple(STAND + Vector((0.2, -0.1, 0.75))), 900.0, (0.62, 0.76, 1.0), angle=30.0, blend=0.12, soft=0.02)
    sc.area("MoonFill", (9.0, 8.0, 5.8), (10.0, 4.5, 0.0), 55.0, (0.45, 0.60, 1.0), (10.0, 2.0))
    sc.room_haze(0.006, (0.6, 0.68, 0.85), 0.5, 0, P["X1"], 0, P["Y1"], P["H"])
    sc.cam("wide", CAM, TARGET, STAND + Vector((0, 0, 1.2)), 8.0)


sc.run("F15", "s_f15", EXPOSURE, build)
