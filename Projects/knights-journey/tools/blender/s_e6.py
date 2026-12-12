"""S-E6: One Pot on the Hearth. Set: kitchen. Light: night-torch. Lens: normal.
Across the long kitchen table late at night toward the great hearth: one
iron pot simmering over orange coals, a wisp of steam; on the boards in
front, half-eaten earthen bowls, torn bread on a board, a wooden ladle
across the pot rim; six mismatched stools in a rough circle; copper pots
catching the glow; a broom and a flour sack by the wall."""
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

EXPOSURE = 1.2
TX, TY, TH, TL = 5.2, 3.6, 0.82, 4.4
CAM = (2.2, 2.75, 1.85)
TARGET = (9.4, 3.75, 0.6)


def bowl(name, loc, salt):
    b = C.lathe(name, [(0, 0), (0.05, 0), (0.08, 0.04), (0.085, 0.06), (0.078, 0.062), (0.07, 0.045), (0, 0.012)], 32,
                C.M("clay", colour=(0.42, 0.26, 0.16)), True)
    b.location = loc
    C.box_mesh(name + "_stew", (0.11, 0.11, 0.004), (loc[0], loc[1], loc[2] + 0.036), C.M("water", deep=(0.14, 0.08, 0.03), murk=0.9))
    return b


def build():
    V2.install()
    K.build(fire=140.0, steam=True)
    tb = KD.table("Table", L=TL, W=1.0, H=TH, salt=860)
    tb.location = (TX, TY, 0)
    r = C.rng(861)
    for k in range(5):
        x = TX - TL / 2 + 0.5 + k * 0.85
        bowl("Bowl%d" % k, (x + r.uniform(-0.1, 0.1), TY + (0.25 if k % 2 else -0.25), TH), 862 + k)
    bd = C.box_mesh("BreadBoard", (0.4, 0.28, 0.025), (TX - 1.2, TY + 0.05, TH + 0.0125), C.M("oak", age="new", scale=3.0))
    for k in range(3):
        br = KD.bread_heel("Heel%d" % k, salt=870 + k)
        br.location = (TX - 1.3 + k * 0.1, TY + 0.02 + (k % 2) * 0.08, TH + 0.025)
        br.rotation_euler = (0, 0, k * 1.1)
    lf = KP.loaf("TornLoaf", R=0.08, H=0.06, salt=873)
    lf.location = (TX - 1.05, TY + 0.1, TH + 0.025)
    for k in range(4):
        l2 = KP.loaf("Loaf%d" % k, R=0.11, H=0.09, salt=1880 + k)
        l2.location = (TX + (-0.45, 0.25, 0.95, 1.6)[k], TY + (0.08, -0.12, 0.10, -0.05)[k], TH)
    # the wooden ladle across the cauldron rim
    ld = KD.wooden_spoon("Ladle", L=0.55)
    ld.scale = (1.0, 1.5, 1.5)
    ld.location = (K.X1 - 0.55, 3.6, 1.03)
    ld.rotation_euler = (0, math.radians(-10), math.radians(70))
    # six mismatched stools in a rough ring
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.3
        st = (KD.stool if k % 2 else KD.stool3)("Stool%d" % k, h=0.42 + 0.04 * (k % 3), salt=880 + k)
        st.location = (TX + 1.5 * math.cos(a) * 1.3, TY + 1.05 * math.sin(a), 0)
    # broom and flour sack against the north wall
    KP.wire("BroomStick", [(1.2, K.Y1 - 0.15, 0.25), (1.35, K.Y1 - 0.08, 1.5)], 0.016, C.M("oak", age="worn"))
    KD.hay_bundle("BroomHead", size=(0.25, 0.08, 0.32), n=500, mat=C.M("straw"), salt=885).location = (1.18, K.Y1 - 0.16, 0.16)
    sk = KD.sack("FlourSack", r=0.22, h=0.6, salt=886, mat=C.M("hessian", colour=(0.82, 0.74, 0.58)))
    sk.location = (1.8, K.Y1 - 0.3, 0)
    C.light("night-torch", sun_turn=0.0, photo=False)
    tc = KD.wall_torch("Torch", lit=True, glow=0.6, salt=887)
    tc.location = (3.4, K.Y1 - 0.05, 2.0)
    tc.rotation_euler = (0, 0, math.radians(180))
    sc.area("TableWarm", (TX - 0.6, TY + 1.4, 2.6), (TX + 0.2, TY, TH), 18.0, (1.0, 0.6, 0.3), (1.2, 1.2))
    sc.room_haze(0.012, (0.95, 0.85, 0.75), 0.5, K.X0, K.X1, K.Y0, K.Y1, K.H)
    sc.cam("normal", CAM, TARGET, (TX - 1.2, TY, TH), 4.0)


sc.run("E6", "s_e6", EXPOSURE, build)
