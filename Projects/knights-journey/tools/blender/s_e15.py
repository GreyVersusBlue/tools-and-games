"""S-E15: The Secret Passage. Set: messenger-ways. Light: day. Lens: long.
Second rework pass. Down a narrow stone corridor to its end wall, where a
door made of the same stones as the wall, its edge toothed like the
courses, stands swung open on a dark passage: worn steps climbing, a thin
shaft of dusty daylight across them from a slit. A worn satchel on an
iron peg beside it, an empty iron bracket, cobwebs in the corner."""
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

EXPOSURE = 1.9
Y = 8.2
HX, DX1, DH = -0.52, 0.30, 1.62        # hinge side, free side, height of the door
CAM = (0.06, 0.0, 1.12)
TARGET = (0.06, Y, 0.93)


def build():
    V2.install()
    st = V3.rock(val=1.0)
    back = C.M("mortar", colour=(0.20, 0.19, 0.17))
    fn = V3.plane_fn((0, Y, 0), (1, 0, 0), (0, 1, 0))
    # lay one wall, then let the stones whose middles fall inside the door become the door
    items = V3.lay(-1.35, 1.35, 0.0, 2.7, row=(0.15, 0.22), run=(0.16, 0.36), depth=0.16, salt=31)
    top = max(c[2] + h[2] for c, h in items if c[2] + h[2] < DH)
    inside = [i for i in items if HX < i[0][0] < DX1 and i[0][2] + i[1][2] <= top + 1e-6]
    rest = [i for i in items if i not in inside]
    V3.blocks("EndWall", rest, st, fn, salt=32)
    lo, hi = min(c[0] - h[0] for c, h in inside), max(c[0] + h[0] for c, h in inside)
    local = [((c[0] - lo, c[1], c[2] + 0.012), h) for c, h in inside]
    d = V3.blocks("StoneDoor", local, st, salt=33)
    bk = C.box_mesh("DoorBack", (hi - lo - 0.20, 0.06, top - 0.02), ((hi - lo) / 2, 0.175, top / 2), C.M("oak", age="dark", scale=1.5))
    g = KP.group("DoorG", [d, bk])
    g.location = (lo, Y, 0)
    g.rotation_euler = (0, 0, math.radians(-80))
    # mortar behind the standing stones
    for nm, a, b, z0, z1 in (("L", -1.6, lo + 0.05, 0, 2.7), ("R", hi - 0.05, 1.6, 0, 2.7), ("T", lo, hi, top + 0.05, 2.7)):
        C.box_mesh("EndBack" + nm, (b - a, 0.22, z1 - z0), ((a + b) / 2, Y + 0.14, (z0 + z1) / 2), back)
    # corridor
    for s in (-1, 1):
        V3.blocks("Side%d" % s, V3.lay(2.5, Y, 0.0, 2.7, salt=36 + s), st, V3.plane_fn((s * 1.2, 0, 0), (0, 1, 0), (s, 0, 0)), salt=38 + s)
        C.box_mesh("SideBack%d" % s, (0.4, 12, 2.7), (s * 1.42, 3.0, 1.35), back)
    C.box_mesh("Floor", (4, 18, 0.1), (0, 6.0, -0.05), C.M("flagstone", scale=0.5, val=0.85))
    C.box_mesh("Ceil", (4, 12, 0.1), (0, 3.0, 2.75), C.M("planks", kind="old", scale=0.5, val=0.6))
    # the passage: its walls, worn steps climbing away, a slit high on the right
    dk = V3.rock(val=0.75)
    P0, P1 = Y + 0.25, Y + 3.6
    for s, x in ((-1, lo - 0.05), (1, hi + 0.08)):
        V3.blocks("Pass%d" % s, V3.lay(P0, P1, 0.0, 3.4, salt=41 + s), dk, V3.plane_fn((x, 0, 0), (0, 1, 0), (s, 0, 0)), salt=43 + s)
        C.box_mesh("PassBack%d" % s, (0.3, 3.6, 3.4), (x + s * 0.22, Y + 2.0, 1.7), back)
    V3.blocks("PassEnd", V3.lay(lo - 0.2, hi + 0.2, 0.0, 3.4, salt=45), dk, V3.plane_fn((0, P1, 0), (1, 0, 0), (0, 1, 0)), salt=46)
    C.box_mesh("PassCeil", (1.6, 3.6, 0.1), (0, Y + 2.0, 3.4), back)
    C.box_mesh("PassEndBack", (2.0, 0.2, 3.6), (0, P1 + 0.2, 1.7), back)
    sc.area("PassFill", ((lo + hi) / 2, P0 + 1.2, 3.2), ((lo + hi) / 2, P0 + 1.0, 0.0), 9.0, (0.9, 0.94, 1.0), (0.5, 1.2))
    V3.blocks("Steps", [(((lo + hi) / 2, P0 + 0.55 + k * 0.30, 0.09 + k * 0.18), ((hi - lo) / 2 + 0.05, 0.19, 0.092)) for k in range(8)], V3.rock(val=1.0, vary=0.2), salt=47, r=0.03)
    C.box_mesh("StepFill", (hi - lo, 2.4, 0.1), ((lo + hi) / 2, P0 + 1.8, 0.0), back)
    sc.spot("SlitShaft", (hi, P0 + 1.75, 2.35), (lo + 0.28, P0 + 1.0, 0.42), 1500.0, (1.0, 0.95, 0.84), angle=9.0, blend=0.15, soft=0.01)
    C.haze(0.09, (0.95, 0.92, 0.85), 0.5, box=((lo, P0 + 0.35, 0.02), (hi, P1 - 0.1, 3.3)))
    # beside the door: satchel on its peg, the empty bracket
    pg = KD.peg("Peg", length=0.14)
    pg.location = (0.78, Y, 1.50)
    pg.rotation_euler = (0, 0, math.radians(180))
    sa = KP.messenger_satchel("Satchel")
    sa.location = (0.78, Y - 0.10, 0.82)
    for o in sa.children_recursive:
        for i, m in enumerate(o.data.materials if o.type == "MESH" else []):
            if m and m.name.startswith("tack"):
                o.data.materials[i] = C.M("worn_leather", tint=(0.42, 0.22, 0.10))
    fe = C.M("iron", kind="forged")
    bx = -0.92
    KP.wire("BrArm", [(bx, Y, 1.30), (bx, Y - 0.10, 1.28), (bx, Y - 0.17, 1.36)], 0.011, fe)
    for z, r_ in ((1.37, 0.045), (1.47, 0.055)):
        KP.wire("BrRing%d" % int(z * 100), [(bx + r_ * math.cos(a / 18 * 6.283), Y - 0.17 + r_ * math.sin(a / 18 * 6.283), z) for a in range(18)], 0.006, fe, cyclic=True)
    for k in range(3):
        a = k * 2.09 + 0.5
        KP.wire("BrRib%d" % k, [(bx + q * math.cos(a), Y - 0.17 + q * math.sin(a), z) for q, z in ((0.01, 1.33), (0.045, 1.37), (0.055, 1.48))], 0.005, fe)
    # cobwebs across the top right corner
    wb = C.M("linen", colour=(0.75, 0.75, 0.72))
    o = Vector((1.18, Y - 0.03, 1.80))
    ends = [o + Vector((-0.42 + 0.06 * k, -0.02 - 0.05 * k, 0.02 - 0.085 * k)) for k in range(6)]
    for k, e in enumerate(ends):
        KP.wire("Web%d" % k, [tuple(o), tuple((o + e) / 2 + Vector((0, 0, -0.012))), tuple(e)], 0.0007, wb)
    for j in range(1, 6):
        KP.wire("WebR%d" % j, [tuple(o + (e - o) * (j / 6.2)) for e in ends], 0.0005, wb)
    C.light("day", sun_turn=270.0, photo=False, elev=25.0)
    sc.area("CorrDay", (-1.0, 5.2, 2.5), (0.3, Y, 0.8), 70.0, (0.88, 0.93, 1.0), (0.6, 1.6))
    sc.area("CorrFill", (0.4, 1.5, 2.4), (0.0, 7.0, 0.5), 25.0, (0.95, 0.95, 1.0), (1.0, 1.0))
    sc.cam("long", CAM, TARGET, (0.3, Y, 1.0), 5.6)


sc.run("E15", "s_e15", EXPOSURE, build)
