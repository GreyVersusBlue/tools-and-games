"""S-F4: Ring of the Blade. Set: armory. Light: late. Lens: table.
At bench height on a plain sword lying across an oak bench with a
whetstone and a pool of oil, an oil-stained rag, the blade catching a
strip of golden light from a low window; behind, soft, the forge glowing
dull orange round an anvil, tongs and hammers on pegs, a second blade in
a vice half-finished; scattered iron filings."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_models as KM
import kit_v2 as V2
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import armory as AR

EXPOSURE = 0.35 + 0.6
BENCH = Vector((2.33, 1.52, 0.0))
BH = 0.55
CAM = (1.01, 0.37, 0.9)
TARGET = (6.45, 5.1, 0.34)


def build():
    V2.install()
    AR.build(forge=25.0, rack=False)
    # the bench and everything on it, built in its own frame and turned
    # square to the camera (bench length across the view)
    oak = C.M("oak", age="dark", scale=1.2)
    parts = [C.box_mesh("BenchTop", (1.8, 0.5, 0.08), (0, 0, BH - 0.04), oak)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(C.box_mesh("BLeg%d%d" % (sx, sy), (0.08, 0.08, BH - 0.08), (sx * 0.8, sy * 0.18, (BH - 0.08) / 2), oak))
    sw = KP.arming_sword("Sword", polished=True)
    sw.location = (-0.32, 0.02, BH)
    sw.rotation_euler = (0, 0, math.radians(4))
    parts.append(sw)
    ws = C.box_mesh("Whetstone", (0.18, 0.05, 0.03), (0.42, -0.14, BH + 0.015), C.M("limestone", scale=2.0, val=0.55))
    C.bevel(ws, 0.008)
    parts.append(ws)
    parts.append(C.box_mesh("OilPool", (0.09, 0.06, 0.0008), (0.24, -0.13, BH + 0.0004), C.M("water", deep=(0.08, 0.06, 0.02), murk=0.5)))
    rg = KD.folded_cloth("Rag", w=0.16, d=0.12, layers=2, mat=C.M("linen", colour=(0.45, 0.38, 0.28)), salt=1340)
    rg.location = (-0.62, -0.12, BH)
    parts.append(rg)
    before = set(bpy.data.objects)
    KD.crumbs("Filings", (0.55, 0.1, BH), (0.25, 0.15), n=120, kind="salt", salt=1341)
    for o in set(bpy.data.objects) - before:
        if o.type == "MESH":
            o.data.materials.clear()
            o.data.materials.append(C.M("iron"))
        if o.parent is None:
            parts.append(o)
    g = KP.group("Bench", parts)
    g.location = BENCH
    g.rotation_euler = (0, 0, math.radians(41 - 90))
    # anvil, tongs, hammers, the vice with a second blade
    iron = C.M("iron", kind="forged")
    av = [C.box_mesh("AnvilBody", (0.5, 0.18, 0.18), (5.2, 4.2, 0.72), iron), C.box_mesh("AnvilWaist", (0.22, 0.14, 0.2), (5.2, 4.2, 0.53), iron),
          C.box_mesh("AnvilFoot", (0.36, 0.26, 0.08), (5.2, 4.2, 0.39), iron)]
    C.box_mesh("AnvilStump", (0.5, 0.5, 0.35), (5.2, 4.2, 0.175), C.M("bark"))
    hn = C.mesh_object("AnvilHorn", [(5.45, 4.13, 0.66), (5.45, 4.27, 0.66), (5.45, 4.27, 0.81), (5.45, 4.13, 0.81), (5.75, 4.2, 0.79)],
                       [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], iron)
    tg = KP.forge_tongs("Tongs")
    tg.rotation_euler = (math.radians(90), 0, math.radians(90))
    tg.location = (6.4, AR.Y1 - 0.05, 1.4)
    for k in range(3):
        pg = KD.peg("HPeg%d" % k)
        pg.location = (5.6 + k * 0.25, AR.Y1 - 0.02, 1.6)
        pg.rotation_euler = (0, 0, math.radians(180))
        KP.wire("HHandle%d" % k, [(5.6 + k * 0.25, AR.Y1 - 0.08, 1.58), (5.6 + k * 0.25, AR.Y1 - 0.08, 1.22)], 0.014, C.M("oak", age="worn"))
        C.box_mesh("HHead%d" % k, (0.12, 0.04, 0.04), (5.6 + k * 0.25, AR.Y1 - 0.08, 1.2), iron)
    C.box_mesh("ViceBench", (0.8, 0.5, 0.8), (3.6, AR.Y1 - 0.35, 0.4), C.M("oak", age="dark"))
    for s in (-1, 1):
        C.box_mesh("ViceJaw%d" % s, (0.06, 0.1, 0.16), (3.6 + s * 0.04, AR.Y1 - 0.35, 0.88), iron)
    b2 = KP.arming_sword("Blank", polished=False, salt=1342)
    b2.rotation_euler = (0, math.radians(-90), math.radians(90))
    b2.location = (3.6, AR.Y1 - 0.35, 0.92)
    C.light("late", sun_turn=200.0, photo=False, elev=6.0)
    sc.spot("SunStrip", (1.6, -0.6, 1.6), (BENCH.x + 0.1, BENCH.y + 0.1, BH), 250.0, (1.0, 0.74, 0.46), angle=5.0, blend=0.3)
    sc.cam("table", CAM, TARGET, BENCH + Vector((0, 0, BH)), 2.8)


sc.run("F4", "s_f4", EXPOSURE, build)
