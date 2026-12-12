"""S-E5: A Quiet Hoof Check. Set: stables. Light: dawn. Lens: normal.
Low in the aisle in pale dawn light: a horse's lower foreleg and hoof from
the side (the body cropped out above), an iron hoof pick on a wooden
block, deep straw, a saddle on its rack, the mail shirt on its stand in
the first light, a burned-low horn lantern, a hoof-oil pot and a rag,
dim horse shapes far down the aisle."""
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
from sets import stables as ST

EXPOSURE = 1.1
HOOF = Vector((3.9, 0.15, 0.0))
CAM = (2.15, -0.45, 0.52)
TARGET = (6.4, 0.42, 0.40)


def build():
    V2.install()
    P = ST.build(open_upper=True, door_open=True, straw=True)
    sc.rough_stalls(P, ST)
    # the near legs of the horse: one stands, one is bent up at rest
    leg = [(0.0, 1.25, 0.095, 0.075), (0.0, 0.80, 0.066, 0.056), (0.004, 0.60, 0.056, 0.048), (0.010, 0.52, 0.058, 0.052), (0.0, 0.44, 0.040, 0.036),
           (-0.004, 0.30, 0.033, 0.027), (-0.010, 0.20, 0.043, 0.037), (0.012, 0.145, 0.036, 0.034), (0.040, 0.085, 0.046, 0.046)]
    bent = [(-0.03, 1.25, 0.095, 0.075), (0.06, 0.92, 0.066, 0.056), (0.15, 0.72, 0.056, 0.050), (0.175, 0.645, 0.056, 0.052), (0.13, 0.59, 0.044, 0.038),
            (0.00, 0.50, 0.034, 0.028), (-0.09, 0.44, 0.042, 0.037), (-0.135, 0.385, 0.035, 0.034), (-0.155, 0.325, 0.046, 0.046)]
    a = V2.horse_leg("LegA", leg, coat="bay", hoof_dir=(0.42, 0, -0.9))
    b = V2.horse_leg("LegB", bent, coat="bay", hoof_dir=(-0.30, 0, -0.92))
    rz = math.radians(84)
    a.location, a.rotation_euler = HOOF + Vector((0.30, 0.30, 0.0)), (0, 0, rz)
    b.location, b.rotation_euler = HOOF, (0, 0, rz)
    body = C.lathe("Barrel", [(math.sin(t) * 0.30, -math.cos(t) * 0.85) for t in [k / 20 * math.pi for k in range(21)]], 32, C.M("horse", coat="bay"), True)
    body.rotation_euler = (math.radians(90), 0, math.radians(-6))
    body.location = (HOOF.x + 0.2, HOOF.y - 0.55, 1.42)
    # block, pick, oil pot and rag within reach
    blk = C.box_mesh("Block", (0.34, 0.36, 0.17), (0, 0, 0.085), C.M("oak", age="worn", scale=2.0))
    C.bevel(blk, 0.015)
    blk.location = (HOOF.x + 0.02, HOOF.y - 0.46, 0.0)
    blk.rotation_euler = (0, 0, 0.35)
    hp = sc.hoof_pick("HoofPick")
    hp.location = (HOOF.x - 0.01, HOOF.y - 0.46, 0.176)
    hp.rotation_euler = (0, 0, math.radians(-60))
    hp.scale = (1.15,) * 3
    pot = C.lathe("OilPot", [(0, 0), (0.048, 0), (0.054, 0.05), (0.046, 0.075), (0.050, 0.082), (0.042, 0.082), (0.036, 0.06), (0, 0.06)], 32,
                  C.M("worn_leather", tint=(0.24, 0.12, 0.055)), True)
    pot.location = (HOOF.x + 0.05, HOOF.y - 0.40, 0.17)
    rag = KD.folded_cloth("Rag", w=0.18, d=0.13, layers=2, salt=850)
    rag.location = (HOOF.x + 0.10, HOOF.y - 0.52, 0.17)
    KD.hay_scatter("Bed", (HOOF.x + 0.3, 0.0, 0), 1.5, 5200, mat=C.M("straw"), salt=853, floor=0.0, stretch=(1.4, 0.8), thick=0.0013)
    # saddle on a wall rack; the mail on its cross-stand beyond
    C.box_mesh("SRack", (0.12, 0.7, 0.12), (6.2, ST.YA0 + 0.28, 0.80), C.M("oak", age="worn"))
    sd = sc.saddle("Saddle")
    sd.rotation_euler = (0, 0, math.radians(90))
    sd.location = (6.2, ST.YA0 + 0.30, 0.87)
    hb = sc.hung_hauberk("Hauberk", salt=852)
    hb.location = (8.2, ST.YA0 + 1.05, 0)
    hb.rotation_euler = (0, 0, math.radians(-84))
    lt = KP.signal_lantern("Lantern")
    lt.location = (HOOF.x + 1.5, HOOF.y + 0.75, 0.0)
    C.fire_light("LanternGlow", (HOOF.x + 1.45, HOOF.y + 0.72, 0.18), 5.0, 0.04, (1.0, 0.52, 0.20)).visible_camera = False
    for k, (x, rz_, coat) in enumerate(((12.4, 200, "black"), (13.2, 170, "bay"))):
        h2 = KF.horse("Herd%d" % k, coat=coat, height=1.55, head_down=0.2)
        h2.location = (x, 0.5 * k - 0.1, 0)
        h2.rotation_euler = (0, 0, math.radians(rz_))
    C.light("dawn", sun_turn=150.0, photo=False, elev=6.0)
    sc.area("HighSlit", (4.6, ST.YA0 + 0.15, 2.5), (3.9, 0.3, 0.4), 34.0, (0.72, 0.84, 1.0), (0.7, 0.5))
    sc.area("DoorDawn", (11.5, ST.YA0 - 0.4, 1.0), (6.0, 0.4, 0.4), 320.0, (0.66, 0.79, 1.0), (2.0, 2.0))
    sc.spot("GoldTouch", (9.5, -0.9, 2.3), (HOOF.x, HOOF.y, 0.45), 130.0, (1.0, 0.74, 0.42), angle=16.0, blend=0.6)
    sc.area("LegKey", (2.3, -1.15, 1.5), (HOOF.x, HOOF.y + 0.1, 0.35), 26.0, (0.74, 0.85, 1.0), (0.7, 0.7))
    sc.area("MailDawn", (6.0, -1.1, 2.4), (7.4, -0.3, 1.1), 22.0, (0.72, 0.84, 1.0), (0.6, 0.5))
    sc.cam("normal", CAM, TARGET, HOOF + Vector((0, 0.1, 0.4)), 4.0)


sc.run("E5", "s_e5", EXPOSURE, build)
