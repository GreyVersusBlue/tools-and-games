"""S-G7: Mug of Water at Sundown. Set: stables. Light: late. Lens: normal.
Outside the stable doors at hip height: a wooden mug of water, beaded
with drops, on a worn stone mounting block; a coil of haul rope, trusses
of hay and a loaded barrow; long golden light across the yard, and far
off by the paddock fence the small dark shape of a horse."""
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

EXPOSURE = 0.2
CAM = (0.0, 0.0, 1.08)
TARGET = (0.05, 6.0, 0.56)
SUN, ELEV = -52.0, 10.0                 # sun ahead and to the left


def build():
    V2.install()
    st = V3.rock(tint=(1.0, 0.94, 0.84), val=1.1)
    C.box_mesh("Ground", (160, 160, 0.2), (0, 60, -0.1), C.M("packed_earth", scale=0.45, val=1.0))
    C.box_mesh("Meadow", (300, 120, 0.1), (0, 90, 0.0), C.M("meadow"))
    # mounting block: two steps, hollowed with use
    V3.blocks("BlockTop", [((0.10, 1.62, 0.545), (0.36, 0.25, 0.085))], V3.rock(tint=(1.0, 0.95, 0.86), val=1.1, vary=0.0, scale=1.4), salt=121, r=0.035, rough=0.006)
    V3.blocks("BlockBody", [((-0.08, 1.63, 0.23), (0.17, 0.23, 0.225)), ((0.275, 1.63, 0.23), (0.17, 0.23, 0.225)), ((0.68, 1.65, 0.14), (0.21, 0.24, 0.14))], st, salt=122, r=0.03)
    m = V4.mug("Mug", drops=42, salt=12)
    m.location = (0.0, 1.53, 0.632)
    m.rotation_euler = (0, 0, math.radians(-28))
    m.scale = (1.15, 1.15, 1.15)
    V3.wet_film("Spill", (0.06, 1.47, 0.631), 0.055, 0.025, salt=2)
    # stable wall at the right with its doors open on the dark
    wfn = V3.plane_fn((2.35, 0, 0), (0, 1, 0), (1, 0, 0))
    V4.wall("Stable", wfn, 1.0, 13.0, 0, 3.4, [(5.2, 0, 7.4, 2.5)], st, salt=123, depth=0.5)
    oak = C.M("oak", age="worn", scale=1.4)
    C.box_mesh("Lintel", (0.56, 2.7, 0.24), (2.58, 6.3, 2.62), oak)
    C.box_mesh("DarkIn", (0.1, 5, 3.4), (6.0, 6.3, 1.7), C.M("dark"))
    C.box_mesh("DarkTop", (4, 5, 0.1), (4.6, 6.3, 3.0), C.M("dark"))
    for s in (-1, 1):
        C.box_mesh("DarkSide%d" % s, (3.4, 0.1, 3.0), (4.6, 6.3 + s * 2.2, 1.5), C.M("dark"))
    for s, y, a in ((-1, 5.2, 172), (1, 7.4, 8)):
        d = sc.rough_boards("YardDoor%d" % s, 1.1, 2.42, 0.05, salt=130 + s, straps=3)
        d.location = (2.28, y, 0.02)
        d.rotation_euler = (0, 0, math.radians(90 + (a if s < 0 else -a)))
    C.box_mesh("Roof", (2.6, 13.5, 0.14), (3.3, 7.0, 3.75), C.M("thatch") if "thatch" in C.LIBRARY else oak).rotation_euler = (0, math.radians(-32), 0)
    # rope coil, hay trusses, barrow
    rc = KD.rope_coil("HaulRope", r_out=0.27, turns=4.5, thick=0.022, salt=3)
    rc.location = (0.95, 2.75, 0.0)
    for k, (x, y, z, rz) in enumerate(((-1.62, 4.0, 0, 6), (-1.75, 4.5, 0, -4), (-1.60, 4.2, 0.38, 14), (-2.55, 4.3, 0, 12), (-1.0, 5.1, 0, 62))):
        t = V4.truss("Truss%d" % k, salt=140 + k)
        t.location = (x, y, z)
        t.rotation_euler = (0, 0, math.radians(rz))
    bw = V4.barrow("Barrow")
    bw.location = (0.75, 5.6, 0)
    bw.rotation_euler = (0, 0, math.radians(200))
    hy = KD.hay_bundle("BarrowHay", size=(0.80, 0.52, 0.36), n=2600, mat=C.M("straw"), salt=150)
    hy.location = (0.75, 5.6, 0.40)
    hy.rotation_euler = (0, 0, math.radians(200))
    KD.hay_scatter("Straws", (0.0, 4.2, 0), 2.6, 1500, mat=C.M("straw"), salt=151, floor=0.0, stretch=(1.0, 1.1), thick=0.0016)
    # paddock fence and the horse
    for k in range(22):
        C.box_mesh("FP%d" % k, (0.14, 0.14, 1.3), (-24 + k * 2.2, 27.0 + 0.02 * k, 0.65), oak)
    for z in (0.5, 1.1):
        C.box_mesh("FR%d" % int(z * 10), (48, 0.06, 0.10), (0, 26.95, z), oak)
    hs = KF.horse("Horse", coat="black", height=1.7, head_down=0.15, mat=C.M("dark", colour=(0.02, 0.015, 0.012)))
    V4.smooth_horse(hs, 0.012, 8)
    hs.location = (-3.2, 28.6, 0)
    hs.rotation_euler = (0, 0, math.radians(168))
    V2.woods(-50, 50, 62, 80, 46, (8, 13), 7)
    C.light("late", sun_turn=SUN, photo=False, elev=ELEV)
    sc.cloudy_sky((1.0, 0.62, 0.30), (0.30, 0.42, 0.62), (1.0, 0.74, 0.50), cover=0.42, scale=4.0, top=0.45, seed=5.2)
    C.sun_lamp(SUN, ELEV, energy=5.5, colour=(1.0, 0.70, 0.38), angle=0.7, name="LateSun")
    sc.area("SkyFill", (0.4, -0.8, 3.0), (0.0, 2.0, 0.4), 34.0, (0.95, 0.90, 0.85), (2.5, 2.0))
    C.haze(0.0008, (1.0, 0.80, 0.55), 0.5, box=((-40, 2.5, 0.05), (2.2, 60, 8)))
    sc.cam("normal", CAM, TARGET, (0.0, 1.49, 0.70), 3.2)


sc.run("G7", "s_g7", EXPOSURE, build)
