"""S-F6: A Plain Wooden Mug. Set: village. Light: dusk. Lens: normal.
At table height at the edge of the square: a plain wooden mug with a
line of wet foam on its rim, on a barrel with a plank top, sharp; behind,
soft, the well with farm tools leaned against it (staffs, a hay fork, a
flail), a trestle of round loaves and bowls, cottages with warm shutters,
oil lanterns on poles, a child's woollen cap left on a stool."""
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

EXPOSURE = 0.85
MUG = Vector((1.7, -6.3, 0.0))
BH = 0.87
CAM = (2.15, -7.55, 1.22)
TARGET = (0.55, -3.0, 0.78)


def build():
    V2.install()
    N.village(lit=True, mill=True)
    KM.place("wine_barrel_01", (MUG.x, MUG.y, 0), 0.4, 1.0)
    for k in range(3):
        pk = C.box_mesh("TopPlank%d" % k, (0.74, 0.21, 0.03), (0, 0, 0), C.M("oak", age="worn", scale=1.6))
        C.bevel(pk, 0.005)
        KP.displace(pk, 0.006, 0.2, salt=k, levels=3)
        pk.location = (MUG.x + 0.01 * k, MUG.y - 0.215 + k * 0.216, BH + 0.015)
        pk.rotation_euler = (0, 0, math.radians(1.5 * k - 1))
    top = BH + 0.031
    wd = C.M("oak", age="new", scale=2.2)
    prof = [(0, 0), (0.043, 0), (0.045, 0.004), (0.0445, 0.018), (0.0425, 0.020), (0.0425, 0.023), (0.0445, 0.025), (0.0435, 0.06), (0.0425, 0.088),
            (0.0408, 0.090), (0.0408, 0.093), (0.0425, 0.095), (0.042, 0.112), (0.040, 0.115), (0.0375, 0.112), (0.037, 0.02), (0, 0.016)]
    mg = C.lathe("Mug", prof, 72, wd, True, jitter=0.012, salt=1400)
    mg.location = (MUG.x, MUG.y - 0.05, top)
    hp = [(MUG.x + 0.043, MUG.y - 0.05, top + 0.095), (MUG.x + 0.080, MUG.y - 0.055, top + 0.09), (MUG.x + 0.085, MUG.y - 0.055, top + 0.045), (MUG.x + 0.045, MUG.y - 0.05, top + 0.022)]
    KP.wire("MugHandle", [tuple(p) for p in KP.catmull([Vector(p) for p in hp], 6)], 0.0075, C.M("oak", age="new", scale=3.0))
    foam = C.M("linen", colour=(0.80, 0.74, 0.60))
    ft = C.lathe("Ale", [(0, 0), (0.036, 0), (0.036, 0.004), (0, 0.005)], 24, C.M("water", deep=(0.16, 0.07, 0.02), murk=0.8), True)
    ft.location = (MUG.x, MUG.y - 0.05, top + 0.088)
    r = C.rng(1401)
    for k in range(90):
        a = r.uniform(0, 6.28)
        q = r.uniform(0.028, 0.041)
        b = C.lathe("Foam%d" % k, [(0, -0.003), (0.003, -0.002), (0.0042, 0), (0.003, 0.002), (0, 0.003)], 8, foam, True)
        b.scale = (r.uniform(0.5, 1.3),) * 3
        b.location = (MUG.x + q * math.cos(a), MUG.y - 0.05 + q * math.sin(a), top + (0.094 if q < 0.036 else 0.112))
    # tools leaned on the well, heads up
    oak = C.M("oak", age="worn", scale=1.5)
    for k, a in enumerate((-100, -82, -66)):
        rad = math.radians(a)
        c, s = math.cos(rad), math.sin(rad)
        KP.wire("Staff%d" % k, [(1.35 * c, 1.35 * s, 0.0), (0.78 * c, 0.78 * s, 0.95), (0.50 * c, 0.50 * s, 1.45 + 0.1 * k)], 0.018, oak)
    for nm, a in (("Fork", -118), ("Fork2", -50)):
        rad = math.radians(a)
        pf = KD.pitchfork(nm)
        c, s = math.cos(rad), math.sin(rad)
        d = (Vector((0.72 * c, 0.72 * s, 1.0)) - Vector((1.35 * c, 1.35 * s, 0))).normalized()
        pf.rotation_euler = d.to_track_quat("X", "Z").to_euler()
        pf.location = (1.35 * c, 1.35 * s, 0)
    tb = KD.table("Trestle", L=3.0, W=0.8, H=0.76, salt=1402)
    tb.location = (-2.3, -2.6, 0)
    tb.rotation_euler = (0, 0, math.radians(12))
    for k in range(6):
        lf = KP.loaf("Loaf%d" % k, R=0.11, H=0.09, salt=1403 + k)
        lf.location = (-3.2 + k * 0.28, -2.8 + k * 0.06 + 0.12 * (k % 2), 0.77)
    for k in range(4):
        KM.place("wooden_bowl_02", (-1.9 + k * 0.28, -2.75 + k * 0.06, 0.77), k, 1.2)
    KM.place("wooden_stool_01", (0.35, -4.6, 0), 0.4, 1.0)
    cap = C.lathe("Cap", [(0.0, 0.10), (0.03, 0.098), (0.065, 0.075), (0.082, 0.035), (0.088, 0.012), (0.092, 0.0), (0.080, 0.0), (0.0, 0.02)], 32, C.M("wool", colour=(0.28, 0.055, 0.035)), True)
    KP.displace(cap, 0.014, 0.05, salt=1410)
    cap.location = (0.35, -4.6, 0.445)
    for k, (x, y) in enumerate(((-4.2, -1.6), (-0.6, 1.9), (3.4, -0.4))):
        KP.wire("LPole%d" % k, [(x, y, 0), (x, y, 2.35), (x + 0.1, y, 2.45), (x + 0.35, y, 2.42)], 0.03, oak)
        ln = KP.signal_lantern("Lantern%d" % k)
        ln.location = (x + 0.35, y, 2.02)
        C.fire_light("LGlow%d" % k, (x + 0.35, y - 0.02, 2.0), 55.0, 0.08, (1.0, 0.55, 0.22)).visible_camera = False
    C.fire_light("MugLamp", (MUG.x - 1.2, MUG.y - 0.7, 1.9), 16.0, 0.12, (1.0, 0.60, 0.28))
    C.light("dusk", sun_turn=300.0, photo=False)
    sc.cloudy_sky((0.36, 0.25, 0.24), (0.035, 0.06, 0.15), (0.20, 0.15, 0.17), cover=0.42, scale=2.0, seed=9.0, top=0.35)
    sc.area("SkyBlue", (3.0, -10.0, 5.0), (0.0, -3.0, 0.0), 160.0, (0.42, 0.52, 0.95), (6.0, 4.0))
    sc.cam("normal", CAM, TARGET, (MUG.x, MUG.y - 0.09, top + 0.06), 4.0)


sc.run("F6", "s_f6", EXPOSURE, build)
