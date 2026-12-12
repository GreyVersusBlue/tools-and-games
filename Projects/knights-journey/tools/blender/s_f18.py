"""S-F18: The Medal on the Peg. Set: armory. Light: dawn. Lens: wide.
Second rework pass. Just inside the armory door: a plain silver medallion
on a leather cord hangs from an iron peg in an oak post, close, catching
the first sun; past it a rack of wooden practice swords and spears and a
bench with cleaned, blunt steel practice swords laid flat; a bucket with
a cloth over its rim, whetstone and oily rag on the swept floor, a broom
by the wall."""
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

from sets import armory as AR

EXPOSURE = 0.25
CAM = (5.62, 2.15, 1.52)
TARGET = (3.85, 4.95, 1.06)
PX, PY = 5.36, 3.22                    # the post, its near face at PY


def build():
    V2.install()
    AR.build(forge=0.0, rack=False)
    for n in ("ForgeHearth", "Coals", "ForgeHood", "ForgeGlow", "WallE", "WallN"):
        sc.drop(n)
    st = V3.rock(tint=(1.0, 0.95, 0.86), val=1.15)
    C.box_mesh("NBack", (8.0, 0.4, AR.H), (3.5, AR.Y1 + 0.28, AR.H / 2), C.M("mortar", colour=(0.42, 0.39, 0.33)))
    V3.blocks("NStones", V3.lay(0.0, 7.0, 0.0, AR.H, row=(0.17, 0.27), run=(0.26, 0.6), salt=51), st, V3.plane_fn((0, AR.Y1, 0), (1, 0, 0), (0, 1, 0)), salt=52)
    for p in KA.wall_with_opening("WallE", AR.Y1 - AR.Y0, AR.H, 0.5, (1.3, 0.0, 3.0, 2.35), C.M("limestone", scale=0.45, val=0.95), axis="Y"):
        p.location = (AR.X1 + 0.25, AR.Y0, 0)
    # the post, its peg and the medallion
    po = C.box_mesh("Post", (0.20, 0.20, AR.H), (PX, PY + 0.10, AR.H / 2), C.M("oak", age="worn", scale=1.4))
    C.bevel(po, 0.016)
    KP.displace(po, 0.006, 0.12, salt=3, levels=4)
    zp, R = 1.60, 0.040
    KP.wire("MedalPeg", [(PX, PY + 0.03, zp - 0.006), (PX, PY - 0.05, zp), (PX, PY - 0.072, zp + 0.018)], 0.0055, C.M("iron", kind="forged"))
    md = V3.medal("Medal", R=R)
    zm = zp - 0.185
    md.location = (PX, PY - 0.018, zm)
    md.rotation_euler = (math.radians(-3), 0, math.radians(8))
    for s in (-1, 1):
        KP.wire("Cord%d" % s, KP.catmull([Vector(p) for p in ((PX, PY - 0.050, zp + 0.006), (PX + s * 0.017, PY - 0.040, zp - 0.03), (PX + s * 0.013, PY - 0.020, zp - 0.09), (PX, PY - 0.018, zm + R + 0.008))], 6),
                0.0021, C.M("tack", tint=(0.22, 0.11, 0.05)))
    # rack of practice swords and spears
    rk = sc.weapon_rack("WeaponRack", n=7, spears=2, salt=1820, w=2.1)
    rk.location = (3.5, AR.Y1 - 0.03, 0)
    # steel ones, cleaned, laid flat on the bench
    bn = KD.bench("SwordBench", length=1.4, h=0.5, salt=1820)
    bn.location = (3.45, 3.72, 0)
    bn.scale = (1.0, 1.35, 1.0)
    bn.rotation_euler = (0, 0, math.radians(24))
    for k in range(3):
        s = V3.steel_blunt("Steel%d" % k)
        q = Vector((-0.30 + 0.03 * k, -0.11 + 0.11 * k, 0.0))
        q.rotate(bn.rotation_euler)
        s.location = (3.45 + q.x, 3.72 + q.y, 0.502)
        s.rotation_euler = (0, 0, math.radians(24 + 2 * (k - 1)))
    bk = KM.place("wooden_bucket_01", (4.42, 4.42, 0.0), rot_z=0.4, name="Bucket")
    bb = [(o.matrix_world @ Vector(c)) for o in bk.instance_collection.objects if o.type == "MESH" for c in o.bound_box]
    bh, br = max(v.z for v in bb), (max(v.x for v in bb) - min(v.x for v in bb)) / 2
    vv = [o.matrix_world @ v.co for o in bk.instance_collection.objects if o.type == "MESH" for v in o.data.vertices]
    mid = sorted(v.z for v in vv if math.hypot(v.x, v.y) > br * 0.93)
    bh = mid[int(len(mid) * 0.97)]
    print("BUCKET", bh, br)

    def rag(x, y):
        d = y * 0.34
        a = abs(d)
        z = bh + 0.012 - (0.0 if a < 0.02 else (a - 0.02) * 0.95) + 0.004 * math.sin(x * 7)
        return (x * 0.25 + 0.006 * math.sin(d * 30), (0.03 if d > 0 else -0.03) * min(1, a / 0.03) + br * (math.sqrt(max(0.0, 1 - (x * 0.25 / br) ** 2)) - 1) * -1 + 0.004 * math.sin(x * 11), z)
    cl = KP.sheet("RimCloth", 1.0, 1.0, 24, 30, C.M("linen", colour=(0.62, 0.55, 0.42)), rag, thick=0.004)
    cl.location = (4.52, 4.42 - br * 0.86, -0.01)
    cl.rotation_euler = (0, 0, 0.3)
    ws = C.box_mesh("Whetstone", (0.20, 0.055, 0.035), (3.99, 3.87, 0.548), V3.rock(val=0.6, vary=0.0))
    C.bevel(ws, 0.008)
    KD.folded_cloth("OilRag", w=0.17, d=0.13, salt=1823).location = (4.00, 3.86, 0.503)
    KM.place("wooden_broom", (2.15, AR.Y1 - 0.16, 0.0), rot_z=0.0, name="Broom")
    C.light("dawn", sun_turn=125.0, photo=False, elev=12.0)
    C.sun_lamp(125.0, 12.0, energy=4.0, colour=(1.0, 0.84, 0.58), angle=0.8, name="DawnSun")
    sc.area("DoorSky", (AR.X1 - 0.05, 2.15, 1.4), (3.5, 4.2, 0.6), 70.0, (0.85, 0.92, 1.0), (1.5, 2.0))
    sc.area("SteelSheen", (2.3, 4.7, 2.6), (3.4, 3.7, 0.5), 25.0, (1.0, 0.95, 0.88), (1.6, 1.0))
    sc.area("MedalSheen", (4.9, 1.9, 2.3), (PX, PY, 1.42), 6.0, (1.0, 0.93, 0.82), (0.5, 0.5))
    sc.area("RoomFill", (3.5, 2.7, AR.H - 0.3), (3.5, 4.0, 0), 60.0, (1.0, 0.95, 0.88), (4.0, 3.0))
    sc.room_haze(0.018, (1.0, 0.94, 0.82), 0.6, AR.X0, AR.X1, AR.Y0, AR.Y1 - 0.06, AR.H)
    sc.cam("wide", CAM, TARGET, (PX, PY, 1.42), 8.0)


sc.run("F18", "s_f18", EXPOSURE, build)
