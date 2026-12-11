"""Set: the castle stables, inside.

Plan (metres, +X east): a long aisle of packed earth and straw runs east
from the west end wall (x = 0) to the east end wall (x = 14), y -1.3..1.3.
A row of four stalls opens off its north side (y 1.3..4.6), each 3.2 m
wide starting at x = 0.6, with oak plank partitions, a plank front 1.3 m
high, a half-door whose upper leaf can be swung open, and a manger and
hay rack against the stone back wall. The south wall is stone with a big
double door near the east end (x 10.4..12.6) that opens onto the training
yard, and two small unglazed windows with shutters. A beamed plank loft
floor overhead at 2.9 m; a ladder climbs to the loft hatch at the east end.

build() makes the bare set and returns positions scenes dress.
"""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP

X0, X1 = 0.0, 14.0
YA0, YA1 = -1.3, 1.3          # aisle
YS1 = 4.6                     # back of the stalls
H = 2.9                       # loft floor
STALL_X0, STALL_W, NSTALL = 0.6, 3.2, 4
DOOR = (10.4, 12.6, 2.5)      # south door x0, x1, height


def stall_x(k):
    """x range of stall k (0 = westmost)."""
    a = STALL_X0 + k * STALL_W
    return a, a + STALL_W


def _walls(stone):
    T = 0.5
    C.box_mesh("WallW", (T, YS1 - YA0 + 2 * T, H + 0.6), (X0 - T / 2, (YA0 + YS1) / 2, (H + 0.6) / 2), stone)
    C.box_mesh("WallE", (T, YS1 - YA0 + 2 * T, H + 0.6), (X1 + T / 2, (YA0 + YS1) / 2, (H + 0.6) / 2), stone)
    C.box_mesh("WallN", (X1 - X0 + 2 * T, T, H + 0.6), ((X0 + X1) / 2, YS1 + T / 2, (H + 0.6) / 2), stone)
    # south wall: the big door and two small windows
    d0, d1, dh = DOOR
    pieces = KA.wall_with_opening("WallS_a", d0 - X0, H + 0.6, T, (2.4, 1.4, 3.0, 2.0), stone, axis="X")
    for p in pieces:
        p.location = (X0, YA0 - T / 2, 0)
    pieces = KA.wall_with_opening("WallS_b", X1 - d0, H + 0.6, T, (0.0, -0.1, d1 - d0, dh), stone, axis="X")
    for p in pieces:
        p.location = (d0, YA0 - T / 2, 0)
    C.box_mesh("DoorLintel", (d1 - d0 + 0.4, T + 0.04, 0.24), ((d0 + d1) / 2, YA0 - T / 2, dh + 0.12), C.M("oak", age="dark"))


def _loft():
    planks = C.M("planks", kind="old", scale=0.6, val=0.7)
    C.box_mesh("LoftFloor", (X1 - X0, YS1 - YA0, 0.06), ((X0 + X1) / 2, (YA0 + YS1) / 2, H + 0.03), planks)
    oak = C.M("oak", age="dark")
    for k in range(9):
        x = X0 + 0.6 + k * 1.6
        C.box_mesh("Joist%d" % k, (0.2, YS1 - YA0, 0.24), (x, (YA0 + YS1) / 2, H - 0.12), oak)
    C.box_mesh("Roof", (X1 - X0 + 1, YS1 - YA0 + 1, 0.2), ((X0 + X1) / 2, (YA0 + YS1) / 2, H + 1.4), planks)


def _stall(k, open_upper=True, salt=0):
    """Partition, front, half-door, manger for stall k."""
    a, b = stall_x(k)
    wood = C.M("planks", kind="old", scale=0.8)
    oak = C.M("oak", age="dark")
    parts = []
    # partitions at both sides (the next stall's shares it)
    for x in (a, b):
        parts.append(C.box_mesh("Part%d_%d" % (k, int(x * 10)), (0.06, YS1 - YA1, 1.55), (x, (YA1 + YS1) / 2, 0.775), wood))
        parts.append(C.box_mesh("Post%d_%d" % (k, int(x * 10)), (0.16, 0.16, H), (x, YA1, H / 2), oak))
    # front: plank panels either side of a 1.2 m half-door
    dx0, dx1 = a + 0.9, a + 2.1
    for (u0, u1, tag) in ((a + 0.08, dx0, "L"), (dx1, b - 0.08, "R")):
        parts.append(C.box_mesh("Front%d%s" % (k, tag), (u1 - u0, 0.06, 1.3), ((u0 + u1) / 2, YA1, 0.65), wood))
    parts.append(C.box_mesh("FrontRail%d" % k, (b - a, 0.10, 0.08), ((a + b) / 2, YA1, 1.34), oak))
    low = KD.plank_door("Door%dL" % k, dx1 - dx0, 1.28, 0.05, kind="old", straps=2, salt=salt)
    low.location = (dx0, YA1, 0.0)
    up = KD.plank_door("Door%dU" % k, dx1 - dx0, 1.0, 0.045, kind="old", straps=2, salt=salt + 1)
    up.location = (dx0, YA1 - 0.03, 1.40)
    up.rotation_euler = (0, 0, math.radians(-100) if open_upper else 0.0)
    # manger and hay rack on the back wall
    parts.append(C.box_mesh("Manger%d" % k, (1.2, 0.5, 0.35), (a + 1.6, YS1 - 0.3, 0.85), oak))
    rack = []
    for j in range(9):
        rack.append(KP.wire("Rack%d_%d" % (k, j), [(a + 1.1 + j * 0.12, YS1 - 0.05, 1.9), (a + 1.1 + j * 0.12, YS1 - 0.45, 1.3)],
                            0.012, oak))
    return dict(door_low=low, door_up=up, x=(a, b))


def build(open_upper=True, door_open=True, straw=True):
    stone = C.M("limestone", scale=0.5, val=0.95)
    C.box_mesh("Floor", (X1 - X0 + 1.0, YS1 - YA0 + 1.0, 0.2), ((X0 + X1) / 2, (YA0 + YS1) / 2, -0.1),
               C.M("packed_earth", scale=0.4, val=0.8))
    _walls(stone)
    _loft()
    stalls = [_stall(k, open_upper, salt=200 + 3 * k) for k in range(NSTALL)]
    # east end: loft ladder up to the hatch
    lad = []
    oak = C.M("oak", age="worn")
    for s in (-1, 1):
        lad.append(C.box_mesh("LadderRail%d" % s, (0.06, 0.06, H + 0.4), (0, s * 0.22, (H + 0.4) / 2), oak))
    for j in range(9):
        lad.append(KP.wire("Rung%d" % j, [(0, -0.22, 0.3 + j * 0.32), (0, 0.22, 0.3 + j * 0.32)], 0.018, oak))
    ladder = KP.group("Ladder", lad)
    ladder.location = (X1 - 0.45, 0.4, 0)
    ladder.rotation_euler = (0, math.radians(-14), 0)
    # the big south door leaves, swung out (or shut)
    d0, d1, dh = DOOR
    w = (d1 - d0) / 2
    for s, x in ((-1, d0), (1, d1)):
        lf = KD.plank_door("YardDoor%d" % s, w, dh - 0.05, 0.07, kind="old", straps=3, salt=230 + s)
        lf.location = (x, YA0 - 0.5, 0)
        if door_open:
            lf.rotation_euler = (0, 0, math.radians(-95) if s < 0 else math.radians(180 + 95))
        else:
            lf.rotation_euler = (0, 0, 0 if s < 0 else math.pi)
    if straw:
        for k in range(NSTALL):
            a, b = stall_x(k)
            KD.hay_scatter("StallStraw%d" % k, ((a + b) / 2, (YA1 + YS1) / 2, 0), 1.5, 5000, mat=C.M("straw"),
                           salt=240 + k, floor=0.0, heap=0.12, stretch=(1.0, 1.1), thick=0.0012)
        KD.hay_scatter("AisleStraw", (7.0, 0.0, 0), 6.0, 2500, mat=C.M("straw"), salt=250, floor=0.0,
                       stretch=(1.2, 0.22), thick=0.0012)
    return dict(stalls=stalls, door=Vector(((d0 + d1) / 2, YA0 - 0.5, 0)), ladder=ladder)


def yard_beyond(salt=0):
    """A quick training yard outside the south door, seen through it at a
    slant: sand running far to the east, a fence line with posts, the
    curtain wall beyond."""
    C.box_mesh("YardSand", (120.0, 60.0, 0.2), (40.0, YA0 - 28.0, -0.1), C.M("packed_earth", scale=0.5, val=1.25))
    oak = C.M("oak", age="worn")
    parts = []
    for k in range(16):
        x = 24.0 + k * 2.6
        parts.append(C.box_mesh("FencePost%d" % k, (0.16, 0.16, 1.4), (x, YA0 - 5.5, 0.7), oak))
    for z in (0.55, 1.15):
        parts.append(C.box_mesh("FenceRail%d" % int(z * 100), (40.0, 0.08, 0.1), (44.0, YA0 - 5.5, z), oak))
    C.box_mesh("YardWallE", (1.5, 60.0, 8.0), (78.0, YA0 - 28.0, 4.0), C.M("limestone", scale=0.6, val=1.0))
    C.box_mesh("YardWallS", (120.0, 1.5, 8.0), (40.0, YA0 - 40.0, 4.0), C.M("limestone", scale=0.6, val=1.0))
    return parts
