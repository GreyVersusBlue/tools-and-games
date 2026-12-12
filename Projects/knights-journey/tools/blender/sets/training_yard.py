"""Set: the training yard.

A raked sand ring, 26 m east-west by 18 m north-south, centred on the
origin, inside a fence of weathered oak posts and two rails. A line of
practice posts stands down the middle (x -6..6, y 2.5). The stable range
closes the north side (y 14..20) with a big open door at x = 0 that is a
dark hole; the castle curtain wall closes the other sides at a distance.
The ground outside the ring is packed earth.

build() returns positions scenes use.
"""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP

RX, RY = 13.0, 9.0                 # ring half-sizes
STABLE_Y = 14.0
DOOR = (-1.3, 1.3, 2.6)           # stable door x0, x1, height


def fence_posts():
    """Positions of the ring fence posts, every 2.2 m round the rectangle,
    with a gap (gate) on the north side at x -1.5..1.5."""
    out = []
    n = int(2 * RX / 2.2)
    for k in range(n + 1):
        x = -RX + k * 2 * RX / n
        out.append((x, -RY))
        if abs(x) > 1.6:
            out.append((x, RY))
    m = int(2 * RY / 2.2)
    for k in range(1, m):
        y = -RY + k * 2 * RY / m
        out.append((-RX, y))
        out.append((RX, y))
    return out


def _fence():
    oak = C.M("oak", age="worn", scale=1.4)
    for i, (x, y) in enumerate(fence_posts()):
        p = C.box_mesh("FPost%d" % i, (0.15, 0.15, 1.45), (x, y, 0.72), oak)
        C.bevel(p, 0.01)
    for z in (0.55, 1.15):
        for side, (a, b, c, axis) in enumerate(((-RX, RX, -RY, "X"), (-RX, -1.6, RY, "X"), (1.6, RX, RY, "X"),
                                                 (-RY, RY, -RX, "Y"), (-RY, RY, RX, "Y"))):
            L = b - a
            if axis == "X":
                C.box_mesh("Rail%d_%d" % (side, int(z * 100)), (L, 0.07, 0.11), ((a + b) / 2, c + 0.09, z), oak)
            else:
                C.box_mesh("Rail%d_%d" % (side, int(z * 100)), (0.07, L, 0.11), (c + 0.09, (a + b) / 2, z), oak)


def _stable_range():
    st = C.M("limestone", scale=0.5, val=1.0)
    d0, d1, dh = DOOR
    for p in KA.wall_with_opening("StableFront", 40.0, 5.0, 0.6, (20.0 + d0, -0.1, 20.0 + d1, dh), st, axis="X"):
        p.location = (-20.0, STABLE_Y, 0)
    C.box_mesh("StableBack", (40.0, 4.0, 5.0), (0.0, STABLE_Y + 5.4, 2.5), st)
    C.box_mesh("StableInFloor", (8.0, 4.0, 0.1), (0.0, STABLE_Y + 1.6, -0.05), C.M("packed_earth", scale=0.4, val=0.6))
    C.box_mesh("StableInCeil", (8.0, 4.0, 0.1), (0.0, STABLE_Y + 1.6, dh + 0.3), C.M("planks", kind="old", scale=0.5))
    for sx in (-1, 1):
        C.box_mesh("StableInSide%d" % sx, (0.3, 4.0, dh + 0.4), (sx * 3.5, STABLE_Y + 1.6, dh / 2), st)
    # roof
    th = C.M("planks", kind="weathered", scale=0.35)
    C.mesh_object("StableRoof", [(-20.5, STABLE_Y - 0.9, 4.8), (20.5, STABLE_Y - 0.9, 4.8), (20.5, STABLE_Y + 3.3, 7.4),
                                 (-20.5, STABLE_Y + 3.3, 7.4)], [(0, 1, 2, 3)], th)
    C.box_mesh("Lintel", (d1 - d0 + 0.5, 0.65, 0.25), (0, STABLE_Y, dh + 0.12), C.M("oak", age="dark"))
    for s, x in ((-1, d0), (1, d1)):
        lf = KD.plank_door("SDoor%d" % s, (d1 - d0) / 2, dh - 0.05, 0.07, kind="old", straps=3, salt=400 + s)
        lf.location = (x, STABLE_Y - 0.32, 0)
        lf.rotation_euler = (0, 0, math.radians(95) if s < 0 else math.radians(180 - 95))


def _walls():
    st = C.M("limestone", scale=0.7, val=1.05)
    C.box_mesh("CurtainS", (90.0, 2.5, 9.0), (0.0, -RY - 14.0, 4.5), st)
    C.box_mesh("CurtainW", (2.5, 70.0, 9.0), (-RX - 16.0, 0.0, 4.5), st)
    C.box_mesh("CurtainE", (2.5, 70.0, 9.0), (RX + 16.0, 0.0, 4.5), st)
    for k in range(20):
        C.box_mesh("MerS%d" % k, (1.1, 2.5, 1.2), (-42 + k * 4.4, -RY - 14.0, 9.6), st)
        C.box_mesh("MerW%d" % k, (2.5, 1.1, 1.2), (-RX - 16.0, -32 + k * 3.6, 9.6), st)
        C.box_mesh("MerE%d" % k, (2.5, 1.1, 1.2), (RX + 16.0, -32 + k * 3.6, 9.6), st)


def practice_posts():
    return [(-6.0 + k * 3.0, 2.5) for k in range(5)]


def build():
    C.box_mesh("Ground", (120.0, 100.0, 0.2), (0.0, 0.0, -0.105), C.M("packed_earth", scale=0.4, val=0.85))
    sand = C.M("packed_earth", scale=0.3, val=1.25)
    C.box_mesh("Sand", (2 * RX, 2 * RY, 0.2), (0.0, 0.0, -0.098), sand)
    # rake furrows: long low ridges across the ring
    rid = []
    for k in range(int(2 * RY / 0.09)):
        y = -RY + 0.05 + k * 0.09
        rid.append(KP.wire("Furrow%d" % k, [(-RX + 0.2, y, 0.0), (RX - 0.2, y + 0.04, 0.0)], 0.006, sand, smooth=False, res=2))
    _fence()
    _stable_range()
    _walls()
    oak = C.M("oak", age="worn", scale=1.6)
    for i, (x, y) in enumerate(practice_posts()):
        p = C.box_mesh("PPost%d" % i, (0.22, 0.22, 1.8), (x, y, 0.9), oak)
        C.bevel(p, 0.02)
        C.box_mesh("PArm%d" % i, (0.8, 0.08, 0.08), (x, y, 1.35), oak)
    return dict(door=Vector((0.0, STABLE_Y, 0.0)))
