"""S-F2: The Saddle Left on Its Stand. Set: stables. Light: overcast. Lens: table.
Second rework pass. At saddle height in the aisle: a worn leather saddle
on a rough oak stand, the bridle looped over its pommel, sharp; behind it
the rough board stalls with a dark rump in one, straw, a hay fork, an
upturned bucket with brush and hoof pick, and the far doorway bright with
a grey day and the pale tents and pennants of the tournament."""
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

from sets import stables as ST

EXPOSURE = 1.35
S = Vector((3.55, -0.10, 1.02))
CAM = (1.35, -1.12, 1.44)
TARGET = (5.16, 0.12, 0.92)


def build():
    V2.install()
    P = ST.build(open_upper=True, door_open=False, straw=True)
    sc.rough_stalls(P, ST, high=False, upper=-172.0)
    bpy.data.objects["RLow2"].rotation_euler = (0, 0, math.radians(-168))     # the horse's stall stands open
    sc.drop("FrontRail2")
    sc.drop("RUp2")
    sc.drop("Ladder")
    sc.drop("WallE")
    for p in KA.wall_with_opening("WallE", ST.YS1 - ST.YA0 + 1.0, ST.H + 0.6, 0.5, (0.65, 0.0, 2.75, 2.35), C.M("limestone", scale=0.5, val=0.95), axis="Y"):
        p.location = (ST.X1 + 0.25, ST.YA0 - 0.5, 0)
    fl = bpy.data.objects["Floor"].data.materials
    fl.clear()
    fl.append(C.M("flagstone", scale=0.55, val=0.55))
    # the field outside
    C.box_mesh("FieldOut", (200, 200, 0.1), (115.5, 0, -0.06), C.M("meadow"))
    cols = [(0.75, 0.72, 0.62), (0.55, 0.16, 0.13), (0.70, 0.68, 0.60), (0.20, 0.30, 0.50)]
    for k, (x, y) in enumerate(((52, -0.6), (58, 2.4), (62, -3.2), (55, 4.6))):
        C.lathe("Tent%d" % k, [(1.9, 0), (2.0, 1.9), (0.05, 3.6), (0, 3.7)], 14, C.M("painted_cloth", colour=cols[k % 4])).location = (x, y, 0)
        KP.wire("TentPole%d" % k, [(x, y, 3.6), (x, y, 4.6)], 0.04, C.M("oak"))
        C.mesh_object("Pen%d" % k, [(x, y, 4.55), (x, y, 4.15), (x - 0.2, y - 1.1, 4.3)], [(0, 1, 2)], C.M("painted_cloth", colour=cols[(k + 1) % 4]))
    # the stand: a riven-oak trestle
    oak = C.M("oak", age="worn", scale=1.6)
    rail = C.box_mesh("StandRail", (0.95, 0.13, 0.13), (S.x, S.y, S.z - 0.065), oak)
    KP.displace(rail, 0.012, 0.2, salt=5, levels=3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            KP.wire("StandLeg%d%d" % (sx, sy), [(S.x + sx * 0.36, S.y + sy * 0.04, S.z - 0.06), (S.x + sx * 0.43, S.y + sy * 0.34, 0.0)], 0.038, oak)
        KP.wire("StandTie%d" % sx, [(S.x + sx * 0.40, S.y - 0.22, 0.36), (S.x + sx * 0.40, S.y + 0.22, 0.36)], 0.022, oak)
    sd = V2.saddle("Saddle", salt=1321)
    sd.location = S
    sd.rotation_euler = (0, 0, math.radians(180))
    # bridle over the pommel, hanging on the camera side
    br = V3.bridle("Bridle")
    br.location = (S.x - 0.27, S.y - 0.12, S.z + 0.235)
    br.rotation_euler = (math.radians(-9), 0, math.radians(-40))
    bk = KM.place("wooden_bucket_01", (5.45, -0.72, 0.0), rot_z=0.5, name="UpBucket")
    zs = [(o.matrix_world @ Vector(c)).z for o in bk.instance_collection.objects if o.type == "MESH" for c in o.bound_box]
    bk.rotation_euler = (math.pi, 0, 0.5)
    bk.location.z = 0.346                              # rim on the floor, the handle let into the straw
    bh = 0.346 - min(zs)
    sc.hoof_pick("HoofPick").location = (5.38, -0.78, bh)
    bs = sc.brush("Brush")
    bs.location = (5.48, -0.64, bh)
    bs.rotation_euler = (0, 0, 0.8)
    hs = KF.horse("Horse", coat="black", height=1.6, head_down=0.8)
    hs.location = (8.75, 2.45, 0)                         # facing the manger, its rump to the open door
    hs.rotation_euler = (0, 0, math.radians(82))
    hf = KD.pitchfork("HayFork")
    hf.location = (8.3, ST.YA0 + 0.30, 0.0)
    hf.rotation_euler = (math.radians(9), 0, 0)
    KD.hay_scatter("StrawNear", (6.5, 0.1, 0), 2.4, 1500, mat=C.M("straw"), salt=77, floor=0.0, stretch=(1.3, 0.4), thick=0.0013)
    C.light("overcast", sun_turn=90.0, photo=False)
    sc.area("DoorSky", (ST.X1 - 0.1, 0.4, 1.4), (6.0, 0.2, 0.4), 260.0, (0.90, 0.94, 1.0), (2.0, 2.1))
    sc.area("SaddleKey", (1.9, -1.15, 2.6), tuple(S), 75.0, (0.95, 0.96, 1.0), (1.2, 0.7))
    sc.area("SaddleRim", (4.6, 1.1, 2.5), tuple(S + Vector((0, 0, 0.1))), 32.0, (0.95, 0.97, 1.0), (0.7, 0.7))
    sc.area("StallFill", (7.4, -0.6, 2.6), (8.8, 2.2, 1.2), 130.0, (0.95, 0.95, 1.0), (1.5, 0.6))
    C.haze(0.005, (0.92, 0.93, 0.95), 0.4, box=((4.5, ST.YA0 + 0.05, 0.05), (ST.X1 - 0.05, 1.25, 2.6)))
    sc.cam("table", CAM, TARGET, S + Vector((-0.1, -0.15, 0.05)), 2.8)


sc.run("F2", "s_f2", EXPOSURE, build)
