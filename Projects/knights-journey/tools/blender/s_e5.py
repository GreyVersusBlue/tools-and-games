"""S-E5: A Quiet Hoof Check. Set: stables. Light: dawn. Lens: table.
Final redo, close up. One lifted hoof in the near ground, sole half turned
to us: horn wall with growth rings, pale sole, dark V of the frog; chestnut
coat of real strand hair lying down the pastern, flaxen feather hanging off
the fetlock. Beside it an iron hoof pick and the oil pot on a worn block,
with hay all round; the standing hoof, saddle, mail shirt and lantern are
soft behind."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_v2 as V2
import kit_b6 as B6
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import stables as ST

EXPOSURE = 1.1
HOOF = Vector((3.9, 0.10, 0.27))
CAM = (3.09, -0.04, 0.46)
TARGET = (3.92, 0.01, 0.212)
F = Vector((1, 0, 0))
R = Vector((0, -1, 0))
U = Vector((0, 0, 1))


def build():
    V2.install()
    P = ST.build(open_upper=True, door_open=True, straw=True)
    sc.rough_stalls(P, ST)
    # the lifted foot: sole turned half to us and to the left, toe hanging
    sole = -F * 0.66 - R * 0.62 - U * 0.22
    B6.horse_foot("Near", HOOF, -sole, -U * 0.92 - R * 0.30, U * 0.80 + R * 0.50 + F * 0.22, salt=51)
    # the one it stands on, behind
    B6.horse_foot("Stand", (HOOF.x + 0.50, HOOF.y - 0.20, 0.03), U, -R * 0.8 + F * 0.5, U + R * 0.05, n_hair=70000, n_feather=3300, salt=52)
    # block with the pick, the oil pot and a rag
    BX, BY, BZ = HOOF.x + 0.03, HOOF.y - 0.25, 0.10
    blk = C.box_mesh("Block", (0.26, 0.30, BZ), (0, 0, BZ / 2), C.M("oak", age="worn", scale=2.0))
    C.bevel(blk, 0.012)
    blk.location = (BX, BY, 0.0)
    blk.rotation_euler = (0, 0, 0.25)
    hp = sc.hoof_pick("HoofPick")
    hp.rotation_euler = (math.radians(90), 0, math.radians(20))
    hp.location = (BX - 0.06, BY + 0.03, BZ + 0.006)
    pot = C.lathe("OilPot", [(0, 0), (0.034, 0), (0.040, 0.035), (0.034, 0.055), (0.037, 0.060), (0.031, 0.060), (0.027, 0.045), (0, 0.045)], 32,
                  C.M("worn_leather", tint=(0.24, 0.12, 0.055)), True)
    pot.location = (BX + 0.06, BY - 0.08, BZ)
    KD.hay_scatter("Bed", (HOOF.x + 0.4, 0.0, 0), 1.3, 9000, mat=C.M("straw"), salt=853, floor=0.0, stretch=(1.3, 0.8), thick=0.0011)
    KD.hay_scatter("BedHeap", (HOOF.x - 0.05, HOOF.y + 0.22, 0), 0.42, 1500, mat=C.M("straw"), salt=854, heap=0.07, floor=0.0, thick=0.0011)
    # saddle on a wall rack; the mail on its cross-stand beyond
    C.box_mesh("SRack", (0.12, 0.7, 0.12), (6.2, ST.YA0 + 0.28, 0.80), C.M("oak", age="worn"))
    sd = sc.saddle("Saddle")
    sd.rotation_euler = (0, 0, math.radians(90))
    sd.location = (6.2, ST.YA0 + 0.30, 0.87)
    hb = sc.hung_hauberk("Hauberk", salt=852)
    hb.location = (8.2, ST.YA0 + 1.05, 0)
    hb.rotation_euler = (0, 0, math.radians(-84))
    lt = KP.signal_lantern("Lantern")
    lt.location = (HOOF.x + 1.3, HOOF.y + 0.42, 0.0)
    C.fire_light("LanternGlow", (HOOF.x + 1.25, HOOF.y + 0.40, 0.18), 5.0, 0.04, (1.0, 0.52, 0.20)).visible_camera = False
    for k, (x, rz_, coat) in enumerate(((12.4, 200, "black"), (13.2, 170, "bay"))):
        h2 = KF.horse("Herd%d" % k, coat=coat, height=1.55, head_down=0.2)
        h2.location = (x, 0.5 * k - 0.1, 0)
        h2.rotation_euler = (0, 0, math.radians(rz_))
    C.light("dawn", sun_turn=150.0, photo=False, elev=6.0)
    sc.area("HighSlit", (4.6, ST.YA0 + 0.15, 2.5), (3.9, 0.3, 0.4), 34.0, (0.72, 0.84, 1.0), (0.7, 0.5))
    sc.area("DoorDawn", (11.5, ST.YA0 - 0.4, 1.0), (6.0, 0.4, 0.4), 320.0, (0.66, 0.79, 1.0), (2.0, 2.0))
    sc.spot("GoldTouch", (6.2, -0.9, 1.5), tuple(HOOF + Vector((0, 0, 0.05))), 60.0, (1.0, 0.72, 0.40), angle=20.0, blend=0.6)
    sc.area("SoleKey", (3.0, 0.75, 0.95), tuple(HOOF), 9.0, (0.76, 0.86, 1.0), (0.45, 0.45))
    sc.area("MailDawn", (6.0, -1.1, 2.4), (7.4, -0.3, 1.1), 22.0, (0.72, 0.84, 1.0), (0.6, 0.5))
    sc.cam("table", CAM, TARGET, HOOF + Vector((-0.03, 0, 0)), 6.0)


sc.run("E5", "s_e5", EXPOSURE, build)
