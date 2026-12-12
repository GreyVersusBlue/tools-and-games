"""Set: the messenger courtyard, a small cobbled yard behind the
messenger-ways.

Yard x 0..14, y 0..12, cobbles. North side: the curtain wall (7 m, with
merlons), a guard tower at the north-east corner (x 10.5..14, y 8.5..12,
16 m) with a straight stone stair climbing the wall's face westward from
its foot to the wall walk. At the tower foot, facing west, a barred door:
oak with iron bands and an iron grille. West side: a dressed stone arch
(an open archway into the messenger-ways, x = 0, y 4..6.4). South side: a
low range with a plank door; east side: the tower and a wall. A small
tree grows by the south range.

build() returns positions.
"""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP

X1, Y1 = 14.0, 12.0
WALL_H = 7.0
TOWER = (10.5, 14.0, 8.5, 12.0, 16.0)
DOOR = Vector((10.5, 9.6, 0.0))          # barred door centre on the tower's west face
ARCH = (4.0, 6.4, 3.6)                   # west arch y0, y1, height to the crown


def stair():
    st = C.M("ashlar")
    parts = []
    n = min(26, int(WALL_H / 0.24))
    body = C.M("limestone", scale=0.6, val=0.95)
    for k in range(n):
        x = TOWER[0] - 0.4 - k * 0.32
        z = 0.24 * (k + 1)
        parts.append(C.box_mesh("Step%d" % k, (0.32, 1.1, z - 0.06), (x, Y1 - 0.55, (z - 0.06) / 2), body))
        tr = C.box_mesh("Tread%d" % k, (0.37, 1.18, 0.065), (x + 0.02, Y1 - 0.59, z - 0.032), st)
        C.bevel(tr, 0.012)
        parts.append(tr)
    return parts


def barred_door(name="BarredDoor"):
    """An oak door with iron bands and a square grille window, hung in a
    deep stone reveal on the tower's west face."""
    d = KD.plank_door(name, 1.1, 2.1, 0.08, kind="old", straps=3, studs=True, salt=600)
    d.rotation_euler = (0, 0, math.radians(90))
    d.location = (TOWER[0] - 0.02, DOOR.y - 0.55, 0)
    iron = C.M("iron", kind="forged")
    bars = []
    for k in range(4):
        bars.append(KP.wire("%s_bar%d" % (name, k), [(TOWER[0] - 0.08, DOOR.y - 0.18 + k * 0.12, 1.45), (TOWER[0] - 0.08, DOOR.y - 0.18 + k * 0.12, 1.85)],
                            0.012, iron))
    for z in (1.5, 1.8):
        bars.append(KP.wire("%s_cross%d" % (name, int(z * 10)), [(TOWER[0] - 0.08, DOOR.y - 0.24, z), (TOWER[0] - 0.08, DOOR.y + 0.24, z)], 0.012, iron))
    C.box_mesh(name + "_grillback", (0.02, 0.44, 0.42), (TOWER[0] - 0.03, DOOR.y, 1.65), C.M("dark"))
    return d


def build(wet=0.0):
    cob = C.M("cobbles", scale=0.22, wet=wet, val=0.9)
    C.box_mesh("Yard", (X1 + 40, Y1 + 40, 0.2), (X1 / 2, Y1 / 2, -0.1), cob)
    stone = C.M("limestone", scale=0.6, val=1.0)
    ash = C.M("ashlar")
    # north curtain wall with merlons
    C.box_mesh("WallN", (X1 + 10, 2.4, WALL_H), (X1 / 2 - 5, Y1 + 1.2, WALL_H / 2), stone)
    for k in range(10):
        C.box_mesh("MerN%d" % k, (0.9, 0.8, 1.1), (-4.0 + k * 1.7, Y1 + 0.4, WALL_H + 0.55), stone)
    # tower
    x0, x1, y0, y1, h = TOWER
    C.box_mesh("Tower", (x1 - x0, y1 - y0 + 2.4, h), ((x0 + x1) / 2, (y0 + y1 + 2.4) / 2, h / 2), stone)
    for k in range(4):
        C.box_mesh("TMer%d" % k, (0.8, 0.8, 1.1), (x0 + 0.4 + k * 1.0, y0 + 0.4, h + 0.55), stone)
    C.box_mesh("TSlit", (0.05, 0.12, 0.9), (x0 - 0.01, (y0 + y1) / 2, 6.5), C.M("dark"))
    C.box_mesh("TSlit2", (0.05, 0.12, 0.9), (x0 - 0.01, (y0 + y1) / 2, 11.0), C.M("dark"))
    # east wall
    C.box_mesh("WallE", (2.0, y0 + 10, WALL_H), (X1 + 1.0, (y0 - 10) / 2, WALL_H / 2), stone)
    stair()
    barred_door()
    C.box_mesh("DoorReveal", (0.3, 1.4, 0.3), (x0 - 0.15, DOOR.y, 2.25), ash)
    # west wall with the dressed arch
    a0, a1, ah = ARCH
    w = a1 - a0
    spring = ah - w / 2
    C.box_mesh("WallW_s", (1.6, a0 + 10, WALL_H), (-0.8, (a0 - 10) / 2, WALL_H / 2), stone)
    C.box_mesh("WallW_n", (1.6, Y1 - a1, WALL_H), (-0.8, (a1 + Y1) / 2, WALL_H / 2), stone)
    C.box_mesh("WallW_top", (1.6, w, WALL_H - ah), (-0.8, (a0 + a1) / 2, (WALL_H + ah) / 2), stone)
    # arch voussoirs and the spandrel fill
    for k in range(13):
        t0, t1 = math.pi * k / 13, math.pi * (k + 1) / 13
        tm = (t0 + t1) / 2
        r = w / 2 + 0.2
        cy, cz = (a0 + a1) / 2 + r * math.cos(tm), spring + r * math.sin(tm)
        v = C.box_mesh("Vous%d" % k, (1.7, 0.42, 0.42), (0, 0, 0), ash)
        v.location = (-0.8, cy, cz)
        v.rotation_euler = (tm - math.pi / 2, 0, 0)
    for s in (-1, 1):
        for j in range(8):
            yy = (a0 + a1) / 2 + s * (w / 2 + 0.01)
            zz = spring * j / 8 + spring / 16
            C.box_mesh("Jamb%d_%d" % (s, j), (1.7, 0.4, spring / 8 - 0.01), (-0.8, yy + s * 0.2, zz), ash)
    # fill the spandrels above the arch curve up to the arch height
    for k in range(16):
        u = (k + 0.5) / 16
        yy = a0 + u * w
        zc = spring + math.sqrt(max(0.0, (w / 2) ** 2 - (yy - (a0 + a1) / 2) ** 2))
        if ah - zc > 0.02:
            C.box_mesh("Spandrel%d" % k, (1.6, w / 16 + 0.01, ah - zc), (-0.8, yy, (ah + zc) / 2), stone)
    # beyond the arch: a dark passage
    C.box_mesh("ArchBeyond", (0.2, w + 1.0, ah + 0.5), (-4.0, (a0 + a1) / 2, (ah + 0.5) / 2), C.M("limestone", scale=0.5, val=0.4))
    # south range
    C.box_mesh("RangeS", (X1 + 10, 5.0, 4.5), (X1 / 2 - 5, -2.5, 2.25), stone)
    C.mesh_object("RangeSRoof", [(-5.5, -5.3, 4.3), (X1 + 5.5, -5.3, 4.3), (X1 + 5.5, 0.4, 6.4), (-5.5, 0.4, 6.4)],
                  [(0, 1, 2, 3)], C.M("planks", kind="weathered", scale=0.35))
    dd = KD.plank_door("RangeDoor", 1.1, 2.1, 0.07, kind="old", straps=2, salt=601)
    dd.location = (7.5, 0.02, 0)
    # a small tree by the south range
    trunk = KP.wire("TreeTrunk", [(3.0, 1.0, 0), (3.1, 1.05, 1.4), (2.9, 1.0, 2.6)], 0.10, C.M("bark"))
    crown = C.box_mesh("TreeCrown", (2.0, 2.0, 1.8), (2.95, 1.0, 3.2), C.M("foliage", colour=(0.07, 0.10, 0.04)))
    KP.displace(crown, 0.45, 0.6, salt=602, levels=2)
    return dict(door=DOOR, arch=ARCH)
