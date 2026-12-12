"""S-F3: Two Groups, One Yard. Set: training-yard. Light: late. Lens: long.
At fence height looking diagonally across the yard with an 85 mm lens so
the practice posts stack up: golden late sun rakes the sand, showing two
sets of hoofprint curves (tight patterns and wide loops) crossing in the
middle; two saddles on separate rails; water buckets and a coiled lunge
rope; a mounting block; two dark horses far off side by side from behind."""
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
from sets import training_yard as TY

EXPOSURE = -1.3
CAM = (-17.5, -12.5, 5.2)
TARGET = (0.0, 0.8, 0.95)


def build():
    V2.install()
    TY.build()
    mud = C.M("packed_earth", scale=0.9, val=0.32)
    band = C.M("packed_earth", scale=0.6, val=0.48)
    # one group rode tight overlapping rings, the other two wide loops
    for k in range(4):
        cx, cy = -5.2 + k * 2.1, -1.4 + k * 0.9
        path = [(cx + 1.5 * math.cos(t), cy + 1.5 * math.sin(t)) for t in [i / 40 * 2 * math.pi for i in range(41)]]
        sc.track_band("Tight%d" % k, path, width=0.30, mat=band)
        sc.hoof_prints("TPr%d" % k, path, mat=mud, spacing=0.42, salt=1340 + k, scatter=0.05, z=0.008)
    for k in range(2):
        path = [(10.0 * math.cos(t) * (1 - 0.14 * k) - 0.5, 5.8 * math.sin(t) * (1 - 0.14 * k) - 0.4) for t in [i / 90 * 2 * math.pi for i in range(91)]]
        sc.track_band("Wide%d" % k, path, width=0.42, mat=band, z=0.006)
        sc.hoof_prints("WPr%d" % k, path, mat=mud, spacing=0.85, salt=1350 + k, scatter=0.04, z=0.009)
    # gear on the two rails
    oak = C.M("oak", age="worn", scale=1.4)
    for k, (x, y) in enumerate(((-9.3, -6.9), (5.6, 5.4))):
        C.box_mesh("SdRail%d" % k, (1.8, 0.12, 0.12), (x, y, 1.0), oak)
        for s in (-1, 1):
            C.box_mesh("SdPost%d_%d" % (k, s), (0.13, 0.13, 1.1), (x + s * 0.8, y, 0.55), oak)
        sd = sc.saddle("Saddle%d" % k)
        sd.location = (x + 0.1, y, 1.07)
    for k, (dx, dy) in enumerate(((0.75, 0.5), (1.15, 0.35), (0.98, 0.78))):
        KM.place("wooden_bucket_01", (-9.3 + dx, -6.9 + dy, 0), k * 1.1, 0.95)
    rc = KD.rope_coil("LungeRope", r_out=0.24, turns=6, thick=0.014, salt=1336)
    rc.location = (-7.6, -6.4, 0.0)
    blk = C.box_mesh("MountBlock", (0.7, 0.5, 0.42), (4.2, 5.2, 0.21), C.M("oak", age="dark", scale=1.2))
    C.bevel(blk, 0.02)
    for k in range(2):
        hs = KF.horse("Horse%d" % k, coat=("black", "bay")[k], height=1.45, head_down=0.15)
        hs.location = (18.0 + k * 0.45, 10.4 + k * 1.0, 0)
        hs.rotation_euler = (0, 0, math.radians(33))
    C.light("late", sun_turn=318.0, photo=False, elev=27.0)
    C.sun_lamp(318.0, 22.0, energy=4.5, colour=(1.0, 0.66, 0.34), name="GoldSun")
    sc.cam("long", CAM, TARGET, (-3.0, 0.0, 0.5), 8.0)


sc.run("F3", "s_f3", EXPOSURE, build)
