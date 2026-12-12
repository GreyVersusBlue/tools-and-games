"""Set: the steward's office and the small room behind its tapestry.

Office: x 0..4.6, y 0..3.8, ceiling 3.0, limestone walls, oak board floor,
beamed plank ceiling. North wall (y = 3.8): a deep window opening
x 1.7..2.7, z 1.0..2.4 with two board shutters folded back inside, no
glass; beyond it, the courtyard roofs below (thatch and stone ridges,
the far curtain wall). East wall: shelves of rolled scrolls and scroll
tubes. West wall (x = 0): a doorway y 1.4..2.4, z 0..2.1 into a small
stone room x -2.8..0, y 0.8..3.2, ceiling 2.6; the doorway is hung with a
heavy woodland tapestry, which a scene may pull aside.

build() returns positions scenes use.
"""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP

X0, X1, Y0, Y1, H = 0.0, 4.6, 0.0, 3.8, 3.0
WIN = (1.7, 2.7, 1.0, 2.4)                    # x0, x1, z0, z1 on the north wall
DOORY = (1.4, 2.4, 2.1)                       # y0, y1, height on the west wall
HX0, HY0, HY1, HH = -2.8, 0.8, 3.2, 2.6       # the hidden room
T = 0.45


def _office(stone, floor, ceil):
    C.box_mesh("Floor", (X1 - X0 + 2 * T, Y1 - Y0 + 2 * T, 0.1), ((X0 + X1) / 2, (Y0 + Y1) / 2, -0.05), floor)
    C.box_mesh("Ceiling", (X1 - X0 + 2 * T, Y1 - Y0 + 2 * T, 0.1), ((X0 + X1) / 2, (Y0 + Y1) / 2, H + 0.05), ceil)
    oak = C.M("oak", age="dark")
    for k in range(4):
        C.box_mesh("Beam%d" % k, (0.22, Y1 - Y0, 0.24), (0.6 + k * 1.15, (Y0 + Y1) / 2, H - 0.12), oak)
    C.box_mesh("WallS", (X1 - X0 + 2 * T, T, H), ((X0 + X1) / 2, Y0 - T / 2, H / 2), stone)
    C.box_mesh("WallE", (T, Y1 - Y0, H), (X1 + T / 2, (Y0 + Y1) / 2, H / 2), stone)
    w0, w1, z0, z1 = WIN
    for p in KA.wall_with_opening("WallN", X1 - X0 + 2 * T, H, T, (w0 + T, z0, w1 + T, z1), stone, axis="X"):
        p.location = (X0 - T, Y1 + T / 2, 0)
    y0, y1, dh = DOORY
    for p in KA.wall_with_opening("WallW", Y1 - Y0, H, T, (y0, 0.0, y1, dh), stone, axis="Y"):
        p.location = (X0 - T / 2, Y0, 0)
    # window reveal sill
    C.box_mesh("Sill", (w1 - w0 + 0.1, T + 0.1, 0.06), ((w0 + w1) / 2, Y1 + T / 2, z0 - 0.03), C.M("limestone", scale=0.3, val=1.05))
    # two shutters folded back against the wall inside
    for s, x in ((-1, w0), (1, w1)):
        sh = KD.shutter("Shutter%d" % s, (w1 - w0) / 2, z1 - z0)
        sh.location = (x, Y1 - 0.03, z0)
        sh.rotation_euler = (0, 0, math.radians(-172) if s < 0 else math.radians(172))
        if s > 0:
            sh.scale.x = -1


def _hidden_room(stone, floor):
    C.box_mesh("HFloor", (X0 - HX0, HY1 - HY0 + 2 * T, 0.1), ((HX0 + X0) / 2, (HY0 + HY1) / 2, -0.05), floor)
    C.box_mesh("HCeil", (X0 - HX0 + T, HY1 - HY0 + 2 * T, 0.1), ((HX0 + X0) / 2, (HY0 + HY1) / 2, HH + 0.05), stone)
    C.box_mesh("HWallW", (T, HY1 - HY0 + 2 * T, HH), (HX0 - T / 2, (HY0 + HY1) / 2, HH / 2), stone)
    C.box_mesh("HWallN", (X0 - HX0, T, HH), ((HX0 + X0) / 2, HY1 + T / 2, HH / 2), stone)
    C.box_mesh("HWallS", (X0 - HX0, T, HH), ((HX0 + X0) / 2, HY0 - T / 2, HH / 2), stone)


def _outside():
    """Courtyard roofs below the window: a few ridged roofs, a far wall."""
    th = C.M("thatch")
    st = C.M("limestone", scale=0.6, val=1.05)
    y = Y1 + 6.0
    for k, (x, w, d, z) in enumerate(((-3.0, 6.0, 5.0, -0.6), (3.2, 5.0, 4.0, -1.4), (9.0, 7.0, 5.0, -0.2))):
        C.box_mesh("HouseW%d" % k, (w, d, 4.0), (x, y + k * 2.0, z - 2.0), st)
        bm_roof = C.mesh_object("Roof%d" % k, [(x - w / 2 - 0.3, y + k * 2 - d / 2 - 0.3, z), (x + w / 2 + 0.3, y + k * 2 - d / 2 - 0.3, z),
                                                (x + w / 2 + 0.3, y + k * 2, z + 2.2), (x - w / 2 - 0.3, y + k * 2, z + 2.2),
                                                (x - w / 2 - 0.3, y + k * 2 + d / 2 + 0.3, z), (x + w / 2 + 0.3, y + k * 2 + d / 2 + 0.3, z)],
                                [(0, 1, 2, 3), (3, 2, 5, 4)], th if k != 1 else C.M("planks", kind="weathered", scale=0.4))
    C.box_mesh("FarWall", (60.0, 2.0, 14.0), (2.0, Y1 + 30.0, -4.0), st)
    for k in range(14):
        C.box_mesh("Merlon%d" % k, (1.0, 2.0, 1.2), (-26.0 + k * 4.2, Y1 + 30.0, 3.6), st)
    C.box_mesh("YardFloor", (80.0, 50.0, 0.2), (2.0, Y1 + 18.0, -9.0), C.M("cobbles", scale=0.4))


def build(tapestry="hang"):
    """tapestry: 'hang' (closed over the doorway) or 'aside' (pulled back
    and gathered to the right of the doorway, seen from the office)."""
    stone = C.M("limestone", scale=0.4, val=0.95)
    floor = C.M("planks", kind="old", scale=0.6, val=0.8)
    _office(stone, floor, C.M("planks", kind="old", scale=0.5, val=0.6))
    _hidden_room(stone, C.M("flagstone", scale=0.5))
    _outside()
    # scroll shelves on the east wall
    sh = KD.shelf("ScrollShelf", w=1.6, h=2.0, d=0.34, n=5, salt=301)
    sh.location = (X1 - 0.18, 1.0, 0)
    sh.rotation_euler = (0, 0, math.radians(90))
    r = C.rng(302)
    tones = [(0.62, 0.52, 0.34), (0.55, 0.46, 0.30), (0.68, 0.58, 0.40)]
    for k in range(5):
        z = KD.shelf_z(2.0, 5, k) + 0.04
        for j in range(r.randint(5, 9)):
            if r.random() < 0.3:
                tb = C.lathe("Tube%d_%d" % (k, j), [(0, 0), (0.03, 0), (0.03, 0.30), (0, 0.30)], 16,
                             C.M("tack", tint=(0.32, 0.20, 0.11)), True)
                tb.rotation_euler = (math.pi / 2, 0, 0)
            else:
                tb = C.lathe("Roll%d_%d" % (k, j), [(0, 0), (0.025, 0), (0.025, 0.28), (0, 0.28)], 16,
                             C.M("parchment", tone=r.choice(tones)), True)
                tb.rotation_euler = (math.pi / 2, 0, math.radians(r.uniform(-8, 8)))
            tb.location = (X1 - 0.08, 0.30 + j * 0.16 + r.uniform(-0.02, 0.02), z + 0.03 + (0.06 if r.random() < 0.25 else 0))
    # the tapestry over the west doorway
    y0, y1, dh = DOORY
    tap = C.M("tapestry")
    if tapestry == "hang":
        def fn(x, y):
            return (0.03 * math.sin(y * 18) + 0.01 * math.sin(y * 41), y, x)
        t = KP.sheet("Tapestry", 2.5, 1.6, 30, 40, tap, fn, thick=0.012)
        t.location = (X0 + 0.06, (y0 + y1) / 2, 1.2)
    else:
        # gathered back to the +Y side, hanging in deep folds from the pole
        def fn(x, y):
            u = (y + 0.8) / 1.6                    # 0..1 across the cloth
            yy = y1 + 0.05 + u * 0.85
            return (0.12 + 0.11 * math.sin(u * 26 + 0.4 * math.sin(x * 3)) * (0.5 + 0.5 * (x + 1.25) / 2.5) + 0.03 * math.sin(u * 61), yy, x)
        t = KP.sheet("Tapestry", 2.5, 1.6, 30, 60, tap, fn, thick=0.012)
        t.location = (X0 + 0.02, 0, 1.2)
        # a cord tie-back
        KP.wire("TieBack", [(X0 + 0.05, y1 + 0.02, 1.05), (X0 + 0.22, y1 + 0.35, 1.0), (X0 + 0.05, y1 + 0.70, 1.05)],
                0.008, C.M("rope"))
    pole = KP.wire("TapPole", [(X0 + 0.08, y0 - 0.3, 2.45), (X0 + 0.08, y1 + 0.9, 2.45)], 0.018, C.M("iron"))
    return dict(win=WIN, door=DOORY)
