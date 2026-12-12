"""S-F12: The Plain Sword. Set: chapel. Light: dawn. Lens: normal.
At the height of the low stone altar step: a plain sword laid across two
worn oak trestles at the chapel's centre in a shaft of pale dawn light
from a small window with open shutters; the nave beyond empty, plain
benches, a single unlit iron candle stand, a round arch and a heavy plank
door ajar."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_v2 as V2
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import new_b4 as N

EXPOSURE = 1.0
S = Vector((6.4, 3.0, 0.0))
TH = 0.74
CAM = (8.65, 3.25, 1.40)
TARGET = (3.2, 2.86, 0.36)


def trestle(name, y):
    """A worn saw trestle: thick top rail along X, four splayed legs."""
    oak = C.M("oak", age="worn", scale=1.4)
    t = C.box_mesh(name + "_top", (0.62, 0.13, 0.11), (S.x, y, TH - 0.055), oak)
    C.bevel(t, 0.014)
    KP.displace(t, 0.012, 0.2, salt=int(y * 10), levels=4)
    for a in (-1, 1):
        for b in (-1, 1):
            lg = KP.wire("%s_leg%d%d" % (name, a, b), [(S.x + a * 0.20, y + b * 0.035, TH - 0.03), (S.x + a * 0.29, y + b * 0.17, 0.0)], 0.027, oak)
        KP.wire("%s_br%d" % (name, a), [(S.x + a * 0.26, y - 0.12, 0.24), (S.x + a * 0.26, y + 0.12, 0.24)], 0.018, oak)


def build():
    V2.install()
    P = N.chapel()
    for k, dy in enumerate((-0.40, 0.34)):
        trestle("Trestle%d" % k, S.y + dy)
    sw = KP.arming_sword("Sword", polished=False)
    sw.location = (S.x + 0.06, S.y - 0.42, TH + 0.012)
    sw.rotation_euler = (0, 0, math.radians(87))
    # plain turned wooden grip in place of the cord-bound one
    for o in list(bpy.data.objects):
        if o.name.startswith(("Sword_cord", "Sword_core")):
            o.data.materials.clear()
            o.data.materials.append(C.M("oak", age="new", scale=4.0))
            if "cord" in o.name:
                o.hide_render = True
    KP.wire("StandPole", [(4.3, 4.35, 0), (4.3, 4.35, 1.2)], 0.015, C.M("iron"))
    for a in range(3):
        t = a * 2.1
        KP.wire("StandFoot%d" % a, [(4.3, 4.35, 0.12), (4.3 + 0.2 * math.cos(t), 4.35 + 0.2 * math.sin(t), 0.0)], 0.012, C.M("iron"))
    cs = KD.candle("CandleStand", h=0.22, r=0.02, lit=False, holder="iron", salt=1700)
    cs.location = (4.3, 4.35, 1.2)
    C.light("dawn", sun_turn=90.0, photo=False, elev=6.0)
    w0, w1, z0, z1 = P["win"]
    sc.spot("DawnShaft", (P["X1"] + 0.6, (w0 + w1) / 2 + 0.3, 3.05), (S.x - 0.2, S.y - 0.1, TH), 1500.0, (1.0, 0.80, 0.55), angle=9.5, blend=0.25, soft=0.02)
    sc.area("NaveBlue", (3.5, 3.0, 4.7), (4.0, 3.0, 0.0), 110.0, (0.56, 0.70, 1.0), (5.0, 3.0))
    sc.area("DoorDawn", (0.5, 2.5, 1.2), (6.0, 3.0, 0.8), 55.0, (0.62, 0.76, 1.0), (0.5, 1.8))
    sc.room_haze(0.018, (0.9, 0.92, 1.0), 0.6, 0, P["X1"], 0, P["Y1"], P["H"])
    sc.cam("normal", CAM, TARGET, S + Vector((0.06, -0.1, TH)), 4.0)


sc.run("F12", "s_f12", EXPOSURE, build)
