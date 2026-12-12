"""S-F9: The Empty Store. Set: village. Light: overcast. Lens: table.
Low inside the doorway of a village storehouse: a small last scatter of
grain on swept earth beside an empty wooden grain bin with its lid
propped open; a flattened empty sack, a coil of frayed rope; wheel ruts
running out of the doorway into the lane; beyond, soft under flat grey
sky, damp thatched cottages and a lone hen pecking far down the lane."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_v2 as V2
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import new_b4 as N
import kit_arch as KA

EXPOSURE = 1.6
SY = -14.0                       # storehouse front wall, its door onto the square
CAM = (-0.55, SY - 4.35, 0.98)
TARGET = (0.24, SY + 1.0, 0.22)


def storehouse():
    wall = C.M("plaster", scale=0.5, tint=(0.66, 0.60, 0.50))
    KA.room(-2.2, 2.2, SY - 4.6, SY, 2.6, wall, C.M("packed_earth", scale=0.5, val=0.70), C.M("planks", kind="old", scale=0.5, val=0.5),
            window=("N", 1.5, 0.0, 3.1, 2.05), thick=0.3)
    oak = C.M("oak", age="dark")
    for k in range(3):
        C.box_mesh("SBeam%d" % k, (4.4, 0.16, 0.18), (0.0, SY - 1.0 - k * 1.2, 2.5), oak)
    for x in (-0.76, 0.96):
        j = C.box_mesh("Jamb%d" % int(x * 100), (0.14, 0.36, 2.1), (x, SY + 0.12, 1.05), oak)
        C.bevel(j, 0.012)
        KP.displace(j, 0.015, 0.4, salt=int(x * 10) + 20, levels=3)
    C.box_mesh("Lintel", (2.0, 0.36, 0.16), (0.1, SY + 0.12, 2.12), oak)
    dr = sc.rough_boards("StoreDoor", 1.55, 2.0, 0.045, salt=1490, straps=2)
    dr.location = (0.90, SY + 0.32, 0.02)
    dr.rotation_euler = (0, 0, math.radians(62))


def build():
    V2.install()
    N.village(lit=False, mill=False)
    sc.drop("Cott6")
    storehouse()
    C.box_mesh("StoreFloor", (4.2, 4.4, 0.02), (0, SY - 2.2, 0.0), C.M("packed_earth", scale=0.5, val=0.62))
    C.box_mesh("LaneOut", (4.6, 7.0, 0.02), (0.1, SY + 3.2, -0.002), C.M("packed_earth", scale=0.3, val=0.75))
    # the grain bin, lid propped, its empty inside turned to the camera
    bx, by = 0.80, SY - 1.15
    parts = []
    for nm, w, x, y, rz in (("Front", 0.95, -0.475, -0.36, 0), ("Back", 0.95, -0.475, 0.36, 0), ("L", 0.70, -0.46, -0.35, 90), ("R", 0.70, 0.46, -0.35, 90)):
        g = sc.rough_boards("Bin" + nm, w, 0.46 if nm == "Front" else 0.56, 0.035, salt=1491 + len(parts), straps=0)
        g.location = (x, y, 0.05)
        g.rotation_euler = (0, 0, math.radians(rz))
        parts.append(g)
    parts.append(C.box_mesh("BinFloor", (0.92, 0.70, 0.04), (0, 0, 0.12), C.M("oak", age="worn")))
    lid = sc.rough_boards("BinLid", 1.0, 0.78, 0.035, salt=1499, straps=0)
    lid.location = (-0.5, 0.36, 0.62)
    lid.rotation_euler = (math.radians(-14), 0, 0)
    parts.append(lid)
    pr = KP.wire("Prop", [(0.42, -0.30, 0.50), (0.42, 0.42, 1.02)], 0.014, C.M("oak", age="worn"))
    parts.append(pr)
    bn = KP.group("Bin", parts)
    bn.location = (bx, by, 0)
    bn.rotation_euler = (0, 0, math.radians(-24))
    # last of the grain: a swept line from the bin's foot to the door
    g_ = np.random.default_rng(1500)
    t = g_.uniform(0, 1, 2600) ** 1.3
    a, b = np.array([bx - 0.55, by - 0.55]), np.array([-0.15, SY + 1.6])
    mid = np.array([-0.15, SY - 1.0])
    q = ((1 - t) ** 2)[:, None] * a + (2 * t * (1 - t))[:, None] * mid + (t ** 2)[:, None] * b
    w = 0.030 + 0.05 * np.abs(np.sin(t * 9))
    q = q + g_.normal(0, 1, q.shape) * w[:, None]
    V2.grain("SpillLine", np.concatenate([q, np.full((len(q), 1), 0.011)], 1), size=0.0040, colour=(0.62, 0.43, 0.19))
    p = np.array([bx - 0.62, by - 0.62]) + g_.normal(0, 1, (2600, 2)) * np.array([0.085, 0.07])
    d = np.exp(-(((p - np.array([bx - 0.62, by - 0.62])) / 0.09) ** 2).sum(1))
    V2.grain("SpillHeap", np.concatenate([p, (0.011 + 0.022 * d * g_.uniform(0, 1, len(p)))[:, None]], 1), size=0.0040, colour=(0.62, 0.43, 0.19), salt=1)
    # flattened sack and frayed rope
    nx, ny = 40, 30
    sk = KP.sheet("FlatSack", 0.78, 0.50, nx, ny, C.M("hessian"), lambda x, y: (x + 0.02 * math.sin(y * 9), y + 0.025 * math.sin(x * 8),
                  0.012 + 0.012 * math.sin(x * 23 + 3 * y) * math.sin(y * 17) + 0.018 * math.exp(-((x - 0.1 + y * 0.4) / 0.05) ** 2)), thick=0.004)
    sk.location = (-0.55, SY - 1.75, 0.016)
    sk.rotation_euler = (0, 0, 0.5)
    rp = KP.rope("Rope", [(-1.15, SY - 0.75, 0.024), (-0.95, SY - 0.55, 0.024), (-0.75, SY - 0.72, 0.024), (-0.92, SY - 0.92, 0.014), (-1.08, SY - 0.80, 0.03),
                          (-0.88, SY - 0.62, 0.03), (-0.55, SY - 0.74, 0.024)], 0.010, fray_end="end", salt=1502)
    for s in (-1, 1):
        path = [(0.1 + s * 0.50 + 0.04 * math.sin(k), SY + 0.2 + k * 0.6) for k in range(26)]
        sc.track_band("Rut%d" % s, path, width=0.12, z=0.0125, mat=C.M("packed_earth", scale=0.5, val=0.42))
    # one hen far up the lane, pecking
    hen = C.lathe("Hen", [(0, -0.15), (0.06, -0.12), (0.095, -0.02), (0.08, 0.08), (0.045, 0.15), (0.02, 0.20), (0, 0.21)], 24, C.M("wool", colour=(0.11, 0.055, 0.03)), True)
    hen.rotation_euler = (math.radians(68), 0, math.radians(75))
    hen.location = (-0.35, SY + 5.4, 0.20)
    KP.strip("HenTail", [(-0.50, SY + 5.36, 0.26), (-0.60, SY + 5.33, 0.36)], 0.09, 0.01, C.M("wool", colour=(0.10, 0.05, 0.03)), up=(0, 0.3, 1))
    KP.wire("HenNeck", [(-0.20, SY + 5.44, 0.20), (-0.10, SY + 5.47, 0.12), (-0.05, SY + 5.48, 0.04)], 0.028, C.M("wool", colour=(0.14, 0.07, 0.035)))
    for s in (-1, 1):
        KP.wire("HenLeg%d" % s, [(-0.34, SY + 5.4 + s * 0.035, 0.12), (-0.33, SY + 5.4 + s * 0.035, 0.0)], 0.006, C.M("horn"))
    C.light("overcast", sun_turn=0.0, photo=False)
    sc.area("DoorSky", (0.1, SY + 0.5, 1.5), (0.2, SY - 1.8, 0.0), 75.0, (0.88, 0.92, 0.98), (1.5, 1.7))
    sc.area("RoomFill", (-1.2, SY - 3.9, 2.2), (0.6, SY - 1.2, 0.3), 14.0, (0.9, 0.93, 1.0), (1.5, 1.0))
    sc.cam("table", CAM, TARGET, (bx - 0.6, by - 0.6, 0.0), 4.0)


sc.run("F9", "s_f9", EXPOSURE, build)
