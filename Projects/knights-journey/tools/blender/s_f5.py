"""S-F5: A Table Full of Everything. Set: library. Light: night-torch. Lens: normal.
Slightly above a reading desk, looking along the slanted top: the tools
of different crafts spread across it and the shelf behind, an unrolled
map, an unstrung yew bow, an iron horseshoe, a wooden spoon and a small
clay jar, a bundle of dried herbs, a half-burned tallow candle in a
pewter holder; shelves of manuscripts in blank leather; dark corners."""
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
from sets import new_b4 as N

EXPOSURE = 0.9
D = Vector((3.0, 3.2, 0.0))
DH = 0.8
CAM = (2.1, 2.0, 1.5)
TARGET = (3.05, 3.35, 0.78)


def bow(name):
    """An unstrung yew short bow: a long gentle curve tapering to the nocks."""
    pts = [(-0.6 + 1.2 * i / 12, 0.04 * math.sin(math.pi * i / 12), 0.012) for i in range(13)]
    tap = [0.5, 0.65, 0.8, 0.9, 0.97, 1.0, 1.0, 1.0, 0.97, 0.9, 0.8, 0.65, 0.5]
    b = KP.wire(name, pts, 0.012, C.M("oak", age="new", scale=4.0), taper=tap)
    KP.wire(name + "_grip", [(-0.06, 0.04, 0.012), (0.06, 0.04, 0.012)], 0.0145, C.M("worn_leather"))
    return b


def horseshoe(name):
    pts = [(0.06 * math.cos(a), 0.065 * math.sin(a), 0.006) for a in [math.radians(-30 + 240 * i / 16) for i in range(17)]]
    return KP.wire(name, pts, 0.008, C.M("iron", kind="forged"))


def build():
    V2.install()
    P = N.library()
    tb = KD.table("Desk", L=1.6, W=0.85, H=DH, salt=1400)
    tb.location = D
    mp = sc.map_sheet("Map", 0.62, 0.45, salt=1401, tone=(0.62, 0.52, 0.35))
    mp.location = (D.x - 0.1, D.y + 0.05, DH + 0.005)
    mp.rotation_euler = (0, 0, math.radians(-6))
    bw = bow("Bow")
    bw.location = (D.x + 0.1, D.y - 0.22, DH)
    bw.rotation_euler = (0, 0, math.radians(14))
    hs = horseshoe("Horseshoe")
    hs.location = (D.x + 0.42, D.y + 0.18, DH + 0.002)
    sp = KD.wooden_spoon("Spoon", L=0.28)
    sp.location = (D.x - 0.5, D.y - 0.12, DH)
    sp.rotation_euler = (0, 0, math.radians(30))
    jr = C.lathe("ClayJar", [(0, 0), (0.035, 0), (0.045, 0.05), (0.03, 0.09), (0.025, 0.1), (0, 0.1)], 24, C.M("clay"), True)
    jr.location = (D.x - 0.58, D.y + 0.2, DH)
    hb = KP.dried_herb_bundle("Herbs")
    hb.location = (D.x + 0.55, D.y - 0.05, DH)
    hb.rotation_euler = (0, 0, math.radians(-40))
    cd = KD.candle("Candle", h=0.09, holder="pewter", lit=True, salt=1402, glow=2.5)
    cd.location = (D.x - 0.25, D.y + 0.32, DH)
    C.light("night-torch", sun_turn=0.0, photo=False)
    tc = KD.wall_torch("Torch", lit=True, glow=1.0, salt=1403)
    tc.location = (P["X1"] - 0.05, 1.0, 1.9)
    tc.rotation_euler = (0, 0, math.radians(90))
    sc.room_haze(0.008, (0.95, 0.85, 0.7), 0.4, 0, P["X1"], 0, P["Y1"], P["H"])
    sc.cam("normal", CAM, TARGET, (D.x, D.y, DH), 4.0)


sc.run("F5", "s_f5", EXPOSURE, build)
