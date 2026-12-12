"""S-G2: The Nervous Stall. Set: stables. Light: dusk. Lens: normal.
From the dark aisle at hip height: a dark horse from behind in its open
stall, head down out of sight at the manger. A lantern on the post at the
aisle's end rims it in amber and catches the straw and a hanging bridle;
beyond the far door the yard is blue dusk."""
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

import kit_v4 as V4

EXPOSURE = 1.5
CAM = (0.35, 0.0, 1.10)
TARGET = (0.45, 5.0, 1.12)
SX0, SX1, SY0, YB, H = -1.45, 1.05, 2.9, 6.3, 2.75       # the stall, back wall, ceiling


def build():
    V2.install()
    st = V3.rock(tint=(1.0, 0.95, 0.88), val=0.9)
    oak, wn = C.M("oak", age="dark", scale=1.4), C.M("oak", age="worn", scale=1.4)
    D0, D1 = 1.45, 2.55                                   # far door
    V4.wall("Back", V3.plane_fn((0, YB, 0), (1, 0, 0), (0, 1, 0)), -2.6, 3.4, 0, H, [(D0, 0, D1, 2.2)], st, salt=101)
    V4.wall("Right", V3.plane_fn((2.95, 0, 0), (0, 1, 0), (1, 0, 0)), -1, YB, 0, H, (), st, salt=103)
    V4.wall("Left", V3.plane_fn((-2.5, 0, 0), (0, 1, 0), (-1, 0, 0)), -1, YB, 0, H, (), st, salt=105)
    C.box_mesh("DoorLintel", (D1 - D0 + 0.4, 0.46, 0.2), ((D0 + D1) / 2, YB + 0.2, 2.28), oak)
    C.box_mesh("Ceil", (8, 9, 0.06), (0, 3, H + 0.03), C.M("planks", kind="old", scale=0.6, val=0.6))
    for k in range(6):
        C.box_mesh("Joist%d" % k, (7, 0.18, 0.2), (0, 0.6 + k * 1.1, H - 0.1), oak)
    C.box_mesh("Floor", (9, 60, 0.1), (0, 20, -0.06), C.M("packed_earth", scale=0.45, val=0.6))
    # stall: posts, worn partitions of three broad boards, a gnawed top rail
    for x in (SX0, SX1):
        for y in (SY0, YB - 0.1):
            p = C.box_mesh("Post%d_%d" % (int(x * 100), int(y * 10)), (0.16, 0.16, H), (x, y, H / 2), oak)
            C.bevel(p, 0.02)
        for j in range(4):
            b = C.box_mesh("PartB%d_%d" % (int(x * 100), j), (0.05, YB - SY0, 0.305), (x, (SY0 + YB) / 2, 0.19 + j * 0.315), wn)
            C.bevel(b, 0.012)
        r_ = C.lathe("Rail%d" % int(x * 100), [(0, 0), (0.06, 0), (0.06, YB - SY0), (0, YB - SY0)], 20, wn, True)
        r_.rotation_euler = (math.radians(-90), 0, 0)
        r_.location = (x, SY0, 1.46)
    mg = C.box_mesh("Manger", (2.2, 0.5, 0.36), (-0.2, YB - 0.28, 0.80), wn)
    C.bevel(mg, 0.015)
    hs = V4.horse_behind("Horse", height=1.55)
    hs.location = (-0.22, 4.25, 0)
    hs.rotation_euler = (0, 0, math.radians(84))
    # straw
    KD.hay_scatter("StallStraw", (-0.2, 4.6, 0), 1.5, 5200, mat=C.M("straw"), salt=1201, floor=0.0, heap=0.10, stretch=(0.85, 1.2), thick=0.0014)
    KD.hay_scatter("AisleStraw", (0.8, 2.9, 0), 2.0, 1500, mat=C.M("straw"), salt=1202, floor=0.0, stretch=(1.1, 0.9), thick=0.0014)
    # lantern on its hook at the far corner of the stall, by the door
    lp = Vector((SX1 + 0.26, 5.55, 1.62))
    ln = KP.signal_lantern("Lantern")
    ln.location = lp
    ln.scale = (1.3, 1.3, 1.3)
    KP.wire("LanternHook", [(SX1, 5.55, 1.98), (SX1 + 0.18, 5.55, 2.02), (SX1 + 0.26, 5.55, 1.97), (SX1 + 0.26, 5.55, 1.93)], 0.009, C.M("iron", kind="forged"))
    C.box_mesh("LanternPost", (0.12, 0.12, H), (SX1, 5.55, H / 2), oak)
    C.fire_light("LanternGlow", tuple(lp + Vector((0.02, -0.16, 0.30))), 75.0, 0.05, (1.0, 0.54, 0.20))
    # hay net at the near left post, bridle and halter on pegs at the right
    V4.hay_net("HayNet", (SX0 + 0.40, SY0 + 0.45, 2.70), 0.18, salt=3, drop=0.98)
    for x, z in ((SX1, 1.78),):
        pg = KD.peg("Peg%d" % int(z * 100), length=0.14)
        pg.location = (x, SY0 - 0.08, z)
        pg.rotation_euler = (0, 0, math.radians(180))
    br = V3.bridle("Bridle")
    br.location = (SX1, SY0 - 0.14, 1.79)
    bk = KM.place("wooden_bucket_01", (1.62, 3.75, 0.0), rot_z=0.8, name="OatBucket")
    oats = C.lathe("Oats", [(0, 0.03), (0.08, 0.02), (0.15, 0), (0, -0.01)], 28, C.M("straw"), True, jitter=0.1, salt=4)
    oats.location = (1.62, 3.75, 0.285)
    # the yard beyond: blue dusk, the far wall
    V4.wall("YardWall", V3.plane_fn((0, 17.0, 0), (1, 0, 0), (0, 1, 0)), -2, 9, 0, 3.0, (), st, salt=107, row=(0.25, 0.35), run=(0.4, 0.8))
    C.light("dusk", sun_turn=0.0, photo=False, elev=-1.0)
    sc.cloudy_sky((0.16, 0.20, 0.34), (0.03, 0.06, 0.17), (0.16, 0.17, 0.26), cover=0.5, scale=5.0, top=0.42, seed=2.1)
    sc.area("YardBlue", (3.0, 12.0, 6.0), (2.0, 13.0, 0), 260.0, (0.42, 0.58, 1.0), (6, 6))
    sc.area("DoorBlue", ((D0 + D1) / 2, YB + 0.3, 1.2), (1.2, 2.0, 0.2), 16.0, (0.40, 0.56, 1.0), (1.0, 1.9))
    sc.area("AisleDim", (0.6, -0.8, 2.4), (0.0, 3.4, 0.9), 26.0, (0.80, 0.84, 1.0), (2.0, 0.6))
    C.haze(0.02, (1.0, 0.85, 0.7), 0.45, box=((-2.4, 1.6, 0.05), (2.9, YB - 0.05, H - 0.05)))
    sc.cam("normal", CAM, TARGET, (0.0, 3.4, 1.2), 3.2)


sc.run("G2", "s_g2", EXPOSURE, build)
