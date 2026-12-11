"""Set: the castle storeroom, a half-sunk stone undercroft.

Plan (metres): floor of worn flagstones at z = 0, x -3..3, y -2.5..2.5,
2.7 m to a beamed plank ceiling. The west wall (x = -3) has one narrow
unglazed slit, low down because the room is half below ground outside,
with a deep splayed reveal and a board shutter folded back. Sacks stand
along the north wall (y = 2.5); a beam carries hanging braids.

build() returns the window centre and the room's bounds.
"""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD

X0, X1, Y0, Y1, H = -3.0, 3.0, -2.5, 2.5, 2.7
SLIT = (0.55, 1.10, 0.30)         # sill z, head z, width (at the outer face)
SLIT_Y = 1.0


def build():
    stone = C.M("limestone", scale=0.5, val=1.05)
    floor = C.M("flagstone", scale=0.55, val=0.85)
    C.box_mesh("Floor", (X1 - X0 + 1, Y1 - Y0 + 1, 0.2), (0, 0, -0.1), floor)
    C.box_mesh("WallE", (0.6, Y1 - Y0 + 1.2, H), (X1 + 0.3, 0, H / 2), stone)
    C.box_mesh("WallN", (X1 - X0 + 1.2, 0.6, H), (0, Y1 + 0.3, H / 2), stone)
    C.box_mesh("WallS", (X1 - X0 + 1.2, 0.6, H), (0, Y0 - 0.3, H / 2), stone)
    C.box_mesh("Ceil", (X1 - X0 + 1.2, Y1 - Y0 + 1.2, 0.12), (0, 0, H + 0.06), C.M("planks", kind="old", scale=0.6, val=0.7))
    for k in range(5):
        C.box_mesh("Joist%d" % k, (0.22, Y1 - Y0, 0.24), (X0 + 0.6 + k * 1.2, 0, H - 0.12), C.M("oak", age="dark"))
    # west wall: thick (1.2 m), the slit through it splays wider inside
    s0, s1, w = SLIT
    # wall_with_opening runs u along +Y from Y0; the slit is centred at y = SLIT_Y
    hole_in = (SLIT_Y - Y0 - 0.45, s0 - 0.1, SLIT_Y - Y0 + 0.45, s1 + 0.15)
    hole_out = (SLIT_Y - Y0 - w / 2, s0, SLIT_Y - Y0 + w / 2, s1)
    for p in KA.wall_with_opening("WallW_in", Y1 - Y0, H, 0.6, hole_in, stone, axis="Y"):
        p.location = (X0 - 0.3, Y0, 0)
    for p in KA.wall_with_opening("WallW_out", Y1 - Y0, H, 0.6, hole_out, stone, axis="Y"):
        p.location = (X0 - 0.9, Y0, 0)
    # splayed sill
    C.box_mesh("SlitSill", (0.6, 0.9, 0.05), (X0 - 0.3, SLIT_Y, s0 - 0.12), C.M("ashlar", scale=0.8))
    sh = KD.shutter("SlitShutter", 0.42, 0.62)
    sh.location = (X0 + 0.01, SLIT_Y + 0.45, s0 - 0.08)
    sh.rotation_euler = (0, 0, math.radians(-75))
    # outside: earth bank up to the slit so only sky shows through it
    C.box_mesh("Bank", (6.0, 12.0, s0), (X0 - 4.2, 0, s0 / 2 - 0.02), C.M("packed_earth"))
    return dict(slit=Vector((X0 - 0.6, SLIT_Y, (s0 + s1) / 2)), bounds=(X0, X1, Y0, Y1, H))


def sacks_along_north(n=5, salt=0):
    r = C.rng(salt)
    out = []
    for i in range(n):
        s = KD.sack("NSack%d" % i, r=0.22 + r.uniform(-0.03, 0.03), h=0.6 + r.uniform(-0.08, 0.08), salt=salt + i)
        s.location = (-1.6 + i * 0.62 + r.uniform(-0.08, 0.08), Y1 - 0.32 + r.uniform(-0.05, 0.05), 0)
        s.rotation_euler = (0, 0, r.uniform(0, 6.28))
        out.append(s)
    return out


def braids(salt=0):
    """Garlic and onion braids hanging from the joists."""
    out = []
    for i, (x, kind) in enumerate(((-1.8, "garlic"), (-1.55, "onion"), (0.6, "garlic"), (1.8, "onion"), (2.05, "garlic"))):
        b = KD.garlic_braid("Braid%d" % i, 0.55, salt=salt + i, kind=kind)
        b.location = (X0 + 0.6 + 1.2 * round((x - X0 - 0.6) / 1.2), 1.6 - (i % 2) * 0.5, H - 0.24)
        out.append(b)
    return out


def south_door(x=-0.8, w=1.0, h=2.0, passage=3.5):
    """Swap the plain south wall for one with a doorway at x, and build a
    short stone passage beyond it running south (y < Y0), its floor at 0.
    Returns the passage's far end (where a torch round the corner sits)."""
    bpy.data.objects.remove(bpy.data.objects["WallS"], do_unlink=True)
    stone = C.M("limestone", scale=0.5, val=1.05)
    x0 = X0 - 0.6
    u = x - x0
    for p in KA.wall_with_opening("WallS", X1 - X0 + 1.2, H, 0.6, (u - w / 2, -0.12, u + w / 2, h), stone, axis="X"):
        p.location = (x0, Y0 - 0.3, 0)
    # round-headed lintel over the door: a dark oak lintel is enough at this distance
    C.box_mesh("DoorLintel", (w + 0.3, 0.62, 0.16), (x, Y0 - 0.3, h + 0.08), C.M("oak", age="dark"))
    ya, yb = Y0 - 0.6, Y0 - 0.6 - passage
    C.box_mesh("PassFloor", (w + 1.4, passage + 0.4, 0.2), (x, (ya + yb) / 2, -0.1), C.M("flagstone", scale=0.5, val=0.8))
    C.box_mesh("PassCeil", (w + 1.4, passage + 0.4, 0.2), (x, (ya + yb) / 2, h + 0.35), stone)
    C.box_mesh("PassWallW", (0.5, passage + 0.4, h + 0.5), (x - w / 2 - 0.45, (ya + yb) / 2, (h + 0.5) / 2), stone)
    # the east side opens round a corner at the far end (where the light comes from)
    C.box_mesh("PassWallE", (0.5, passage - 1.2, h + 0.5), (x + w / 2 + 0.45, ya - (passage - 1.2) / 2, (h + 0.5) / 2), stone)
    C.box_mesh("PassEnd", (w + 3.0, 0.5, h + 0.5), (x + 1.0, yb - 0.25, (h + 0.5) / 2), stone)
    return Vector((x + w / 2 + 0.9, yb + 0.6, 1.5))
