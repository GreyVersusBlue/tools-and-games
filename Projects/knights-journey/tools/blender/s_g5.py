"""S-G5: Bread on the Village Wall. Set: village-edge. Light: late. Lens: wide."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix, Vector

import common as C
import kit_arch as KA
import kit_v2 as V2
import kit_v3 as V3
import kit_b5 as B5
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import courtyard as CY
from sets import forest_edge as FE
from sets import training_yard as TY



EXPOSURE = -0.7
WT = 0.82
CAM = (-0.50, -0.10, 1.20)
TARGET = (1.15, 7.0, 0.72)


def build():
    V2.install()
    C.box_mesh("Ground", (500.0, 500.0, 0.2), (0.0, 120.0, -0.1), C.M("meadow"))
    C.box_mesh("Stubble", (70.0, 46.0, 0.02), (36.8, 31.0, 0.004), C._tex_mat("stubble", "brown_mud_dry", 0.25, (1.0, 0.84, 0.46), 0.8, 1.15, 1.0))
    # dry-stone wall running away along +Y
    rk = V3.rock(tint=(0.95, 0.88, 0.74), scale=0.9, val=0.95)
    for tag, x, inw, salt in (("L", 0.0, (1, 0, 0), 1), ("R", 0.50, (-1, 0, 0), 2)):
        it = V3.lay(-1.0, 13.0, 0.0, WT - 0.10, row=(0.09, 0.17), run=(0.16, 0.42), depth=0.17, proud=0.028, gap=0.006, salt=1960 + salt)
        V3.blocks("Dry" + tag, it, rk, V3.plane_fn((x, 0, 0), (0, 1, 0), inw), rough=0.012, r=0.028, salt=salt)
    r = C.rng(1961)
    y, caps = -1.0, []
    while y < 13.0:
        L = r.uniform(0.34, 0.62)
        caps.append(((0.25 + r.uniform(-0.02, 0.02), y + L / 2, WT - 0.045 + r.uniform(-0.006, 0.006)), (0.30 + r.uniform(-0.02, 0.03), L / 2 - 0.006, 0.050)))
        y += L
    V3.blocks("Caps", caps, rk, None, rough=0.008, r=0.022, salt=5)
    C.box_mesh("WallFar", (0.5, 60.0, WT), (0.25, 43.0, WT / 2), C.M("limestone", scale=0.5, val=0.75))
    top = WT + 0.008
    # half-eaten loaf: one whole side torn away to crumb
    h = B5.half_loaf("Loaf", R=0.115, H=0.105, salt=3)
    h.location, h.rotation_euler = (0.24, 1.48, top), (0, 0, math.radians(-38))
    bd = B5.bandage("Bandage")
    bd.location, bd.rotation_euler, bd.scale = (0.17, 1.12, top), (0, 0, math.radians(-22)), (1.15,) * 3
    KM.place("wooden_bowl_01", (0.32, 1.92, top), 0.4, 0.75)
    sa = KP.worn_travel_bag("Satchel", strap="slack")
    sa.location, sa.rotation_euler = (0.27, 2.55, top), (0, 0, math.radians(-62))
    B5.glove("GloveA", (0.33, 1.16, top + 0.012), math.radians(70), 1)
    B5.glove("GloveB", (0.36, 1.22, top + 0.034), math.radians(112), 2)
    V2.verge((-3.6, -0.05, 0.6, 14.0), 2600, 1962, flowers=0.15)
    V2.verge((0.55, 2.4, 0.6, 14.0), 1300, 1963, flowers=0.15)
    # harvested field in stooks, then the village
    k = 0
    for i in range(7):
        for j in range(5):
            B5.stook("Stk%d" % k, (3.6 + i * 4.4 + r.uniform(-1.2, 1.2), 9.5 + j * 6.0 + r.uniform(-1.8, 1.8), 0), k)
            k += 1
    V2.verge((1.6, 26.0, 6.0, 30.0), 2600, 1964, scale=(0.35, 0.6))
    for k, (x, y, rz) in enumerate(((3.0, 50.0, 0.2), (12.0, 54.0, -0.3), (21.0, 50.0, 0.5), (-8.0, 54.0, 0.1), (30.0, 57.0, -0.2))):
        V2.cottage("Vil%d" % k, (x, y), rz=rz)
    sm = bpy.data.materials.new("SmokeThread")
    nt = sm.node_tree
    b_ = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b_.inputs["Base Color"].default_value = (0.9, 0.85, 0.8, 1)
    b_.inputs["Alpha"].default_value = 0.035
    for q in range(3):
        KP.wire("Smoke%d" % q, [(12.0 + 0.5 * t + 0.35 * math.sin(t * 1.3 + q), 54.0, 5.2 + t * 1.1) for t in np.linspace(0, 7, 24)], 0.34 + 0.1 * q, sm, taper=[0.2 + 0.05 * i for i in range(24)])
    V2.woods(-40, 60, 70, 100, 50, (8, 13), 1965)
    C.light("late", sun_turn=300.0, photo=False, elev=12.0)
    C.sun_lamp(298.0, 15.0, energy=4.6, colour=(1.0, 0.62, 0.30), name="GoldSun")
    C.haze(0.0022, (1.0, 0.80, 0.54), 0.6, box=((-120, 12, 0.02), (160, 140, 22)))
    sc.cloudy_sky((1.0, 0.80, 0.52), (0.34, 0.46, 0.66), (1.0, 0.84, 0.66), cover=0.45, scale=2.6, seed=7.0, top=0.45)
    sc.cam("wide", CAM, TARGET, (0.22, 1.35, WT), 5.6)


sc.run("G5", "s_g5", EXPOSURE, build)
