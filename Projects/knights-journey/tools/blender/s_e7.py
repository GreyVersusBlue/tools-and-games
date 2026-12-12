"""S-E7: The Golden Ladle. Set: kitchen. Light: late. Lens: table.
Close on a wall shelf in a quiet kitchen corner at the end of the day:
the golden ladle leaning on the stone, the plain blue sash folded
beside it, glinting in thin low sun; a spice jar with a cork, dried
herbs; behind, soft, a table with an elaborate unfinished plate, a stool
pushed away, a hanging copper pot."""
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
from sets import kitchen as K

EXPOSURE = 1.1
SHELF = Vector((1.2, K.Y1 - 0.18, 1.35))
CAM = (SHELF.x + 0.95, SHELF.y - 0.85, SHELF.z + 0.18)
TARGET = (SHELF.x - 0.05, SHELF.y + 0.02, SHELF.z + 0.12)


def build():
    V2.install()
    K.build(fire=30.0, steam=False)
    oak = C.M("oak", age="dark", scale=2.0)
    C.box_mesh("Shelf", (1.4, 0.32, 0.04), (SHELF.x, SHELF.y, SHELF.z - 0.02), oak)
    for s in (-1, 1):
        C.box_mesh("Bracket%d" % s, (0.04, 0.26, 0.2), (SHELF.x + s * 0.55, SHELF.y + 0.02, SHELF.z - 0.14), oak)
    ld = KP.golden_ladle("GoldenLadle")
    ld.location = (SHELF.x - 0.05, SHELF.y - 0.11, SHELF.z)
    ld.rotation_euler = (math.radians(6), 0, math.radians(60))
    # folded blue sash
    sash = KP.folded_cloth("Sash", 0.46, 0.26, C.M("ribbon", colour=(0.03, 0.09, 0.36)), layer=0.005, salt=890, crumple=0.007, lift=0.018)
    sash.location = (SHELF.x + 0.28, SHELF.y - 0.03, SHELF.z)
    sash.rotation_euler = (0, 0, math.radians(-12))
    jar = C.lathe("SpiceJar", [(0, 0), (0.035, 0), (0.042, 0.05), (0.03, 0.085), (0.02, 0.095), (0, 0.095)], 24, C.M("glazed", colour=(0.42, 0.30, 0.16)), True)
    jar.location = (SHELF.x - 0.38, SHELF.y + 0.02, SHELF.z)
    ck = C.lathe("Cork", [(0, 0), (0.018, 0), (0.02, 0.025), (0, 0.025)], 16, C.M("bark", colour=(0.48, 0.36, 0.22)), True)
    ck.location = (SHELF.x - 0.38, SHELF.y + 0.02, SHELF.z + 0.09)
    hb = KP.dried_herb_bundle("Herbs")
    hb.location = (SHELF.x - 0.58, SHELF.y + 0.05, SHELF.z)
    hb.rotation_euler = (0, 0, math.radians(70))
    # the table behind with the elaborate unfinished plate
    tb = KD.table("Table", L=2.4, W=0.9, H=0.82, salt=891)
    tb.location = (3.6, 4.4, 0)
    pl = C.lathe("Platter", [(0, 0), (0.2, 0), (0.24, 0.02), (0.22, 0.022), (0, 0.006)], 40, C.M("pewter"), True)
    pl.location = (3.4, 4.3, 0.82)
    r = C.rng(892)
    for k in range(9):
        a = k * 0.7
        c = (KD.carrot, KD.onion, KD.turnip)[k % 3]("Garnish%d" % k, salt=893 + k)
        c.location = (3.4 + 0.15 * math.cos(a), 4.3 + 0.15 * math.sin(a), 0.84)
        c.scale = (0.6, 0.6, 0.6)
    st = KD.stool("PushedStool", salt=899)
    st.location = (4.6, 3.6, 0)
    st.rotation_euler = (math.radians(4), 0, 0.5)
    C.light("late", sun_turn=200.0, photo=False, elev=8.0)
    sc.spot("SunBeam", (3.2, -0.25, 2.6), tuple(SHELF + Vector((0, 0, 0.12))), 700.0, (1.0, 0.70, 0.40), angle=9.0, blend=0.5)
    sc.cam("table", CAM, TARGET, SHELF + Vector((-0.05, 0.1, 0.12)), 2.0)


sc.run("E7", "s_e7", EXPOSURE, build)
