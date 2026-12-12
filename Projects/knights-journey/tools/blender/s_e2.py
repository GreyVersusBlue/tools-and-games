"""S-E2: The Weaving Pattern. Set: training-yard. Light: late. Lens: wide.
Raised on the fence looking down over the display yard in warm low sun:
interlacing curved hoofprint tracks, golden dust haze at the far end,
dropped wool ribbons, a stool by the rail, garlands on the fence, tiny
horses far off."""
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

EXPOSURE = -1.25
CAM = (-12.6, -8.8, 3.9)
TARGET = (0.0, 1.0, 0.0)


def build():
    V2.install()
    TY.build()
    mud = C.M("packed_earth", scale=0.9, val=0.35)
    for k in range(6):
        path = []
        A, B = 7.5 + 1.2 * math.sin(k * 1.7), 4.2 + 0.9 * math.cos(k * 2.3)
        for i in range(80):
            t = i / 79 * 2 * math.pi
            path.append((A * math.sin(t + k * 0.5) + 0.6 * math.sin(3 * t + k), B * math.sin(2 * t + k * 0.9)))
        sc.track_band("Band%d" % k, path, width=0.34, mat=C.M("packed_earth", scale=0.6, val=0.50), salt=826 + k)
        sc.hoof_prints("Weave%d" % k, path, mat=mud, spacing=0.7, salt=820 + k, scatter=0.03, z=0.008)
    r = C.rng(830)
    cols = [(0.05, 0.12, 0.42), (0.50, 0.10, 0.06), (0.62, 0.48, 0.10)]
    for k in range(5):
        x, y = -9.8 + r.uniform(0, 3), -6.6 + r.uniform(0, 2.6)
        a = r.uniform(0, 6.28)
        pts = [(x + 0.11 * i * math.cos(a) + 0.05 * math.sin(i), y + 0.11 * i * math.sin(a) + 0.05 * math.cos(i * 1.3), 0.012 + 0.02 * (i % 3 == 1)) for i in range(9)]
        KP.strip("Ribbon%d" % k, [tuple(p) for p in KP.catmull([Vector(p) for p in pts], 5)], 0.05, 0.002, C.M("ribbon", colour=cols[k % 3]))
    KM.place("wooden_stool_01", (-10.9, -7.3, 0), 0.6, 1.05)
    green = C.M("foliage", colour=(0.07, 0.15, 0.04))
    for k in range(6):
        x0 = -TY.RX + k * 2.2
        pts = [(x0 + 2.2 * i / 10, -TY.RY + 0.12, 1.12 - 0.22 * math.sin(math.pi * i / 10)) for i in range(11)]
        KP.wire("Garland%d" % k, pts, 0.04, green)
    for k in range(5):
        y = -TY.RY + k * 2.2
        pts = [(-TY.RX + 0.12, y + 2.2 * i / 10, 1.12 - 0.22 * math.sin(math.pi * i / 10)) for i in range(11)]
        KP.wire("GarlandW%d" % k, pts, 0.04, green)
    sc.leafy("Garland", per=1500, size=0.045, colour=(0.09, 0.20, 0.05), salt=832)
    for k, (x, y, rz) in enumerate(((10.5, 6.8, 190), (11.6, 5.0, 170), (9.4, 7.6, 205))):
        hs = KF.horse("FarHorse%d" % k, coat=("bay", "black")[k % 2], height=1.4, head_down=0.2 * k)
        hs.location = (x, y, 0)
        hs.rotation_euler = (0, 0, math.radians(rz))
    C.light("late", sun_turn=122.0, photo=False, elev=27.0)
    C.sun_lamp(122.0, 24.0, energy=4.5, colour=(1.0, 0.66, 0.34), name="GoldSun")
    C.haze(0.0016, (1.0, 0.78, 0.48), 0.7, box=((-40.0, -40.0, 0.02), (60.0, 60.0, 7.0)))
    sc.cam("wide", CAM, TARGET, (0.0, 0.0, 0.0), 8.0)


sc.run("E2", "s_e2", EXPOSURE, build)
