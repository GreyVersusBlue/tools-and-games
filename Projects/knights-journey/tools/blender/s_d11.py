"""S-D11: The Messenger's Satchel. Set: messenger-ways (the messenger courtyard). Light: moon. Lens: normal.

Rebuilt after Devon's batch 3 review. From inside the dark stone passage,
looking out through the dressed arch at the empty courtyard under the
moon. On the passage wall, in the bar of moonlight that comes in through
the arch, a leather satchel with a buckled flap hangs from an iron peg
over a worn bench; on the bench a folded message with blank wax. Damp
cobbles, a barrel, a small tree, the barred tower door and the guard
tower dark against a clouded night sky. No warm light anywhere.

    blender -b --factory-startup -P scripts/s_d11.py -- --preview
    blender -b --factory-startup -P scripts/s_d11.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc
from sets import messenger_court as MC

EXPOSURE = 1.5
WY, SY = 6.75, 3.65                       # inner faces of the passage walls
PEG = Vector((-3.15, WY, 1.66))
CAM = (-6.9, 4.35, 1.45)
TARGET = (0.0, 6.35, 1.42)


def passage():
    """The messenger-ways passage behind the west arch, with the arch's
    piers rebuilt as bonded quoins and a chamfered voussoir ring."""
    stone = C.M("limestone", scale=0.45, val=0.9)
    ash = C.M("ashlar", scale=0.8)
    for o in list(bpy.data.objects):
        if o.name.startswith(("Jamb", "Vous", "Spandrel", "WallW_")):
            bpy.data.objects.remove(o, do_unlink=True)
    a0, a1, ah = MC.ARCH
    w, spr = a1 - a0, ah - (a1 - a0) / 2
    L = 26.0
    pan = KA.arched_panel("WallW", L, MC.WALL_H, 1.6, [((a0 + a1) / 2 + 10.0, w, spr)], stone, kind="round")
    pan.rotation_euler = (0, 0, math.radians(90))
    pan.location = (-0.8, -10.0, 0)
    r = C.rng(630)
    cy = (a0 + a1) / 2
    for face, sx in ((-1.6, -1), (0.0, 1)):
        # quoins: long and short blocks in turn
        for s in (-1, 1):
            z, j = 0.0, 0
            while z < spr - 0.05:
                h = min(r.uniform(0.24, 0.34), spr - z)
                if spr - z - h < 0.12:
                    h = spr - z
                d = 0.46 if j % 2 else 0.28
                b = C.box_mesh("Quoin%d_%d_%d" % (sx, s, j), (0.14, d, h - 0.014), (face + sx * 0.005, cy + s * (w / 2 + d / 2 - 0.015), z + h / 2), ash)
                C.bevel(b, 0.018)
                z, j = z + h, j + 1
        n = 15
        for k in range(n):
            tm = math.pi * (k + 0.5) / n
            R = w / 2 + 0.17
            arc = math.pi * R / n - 0.014
            v = C.box_mesh("Vouss%d_%d" % (sx, k), (0.15, arc, 0.37), (0, 0, 0), ash)
            C.bevel(v, 0.018)
            v.location = (face + sx * 0.005, cy + R * math.cos(tm), spr + R * math.sin(tm))
            v.rotation_euler = (tm - math.pi / 2, 0, 0)
    C.box_mesh("PassN", (6.5, 0.6, 4.4), (-4.85, WY + 0.3, 2.2), stone)
    C.box_mesh("PassS", (6.5, 0.6, 4.4), (-4.85, SY - 0.3, 2.2), stone)
    C.box_mesh("PassW", (0.4, 4.4, 4.4), (-8.3, 5.2, 2.2), stone)
    C.box_mesh("PassCeil", (6.6, 4.2, 0.12), (-4.85, 5.2, 4.1), C.M("planks", kind="old", scale=0.6, val=0.6))
    for k in range(4):
        C.box_mesh("PassBeam%d" % k, (0.22, 3.1, 0.24), (-2.2 - k * 1.3, 5.2, 3.93), C.M("oak", age="dark"))


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MC.WALL_H = 4.0
    MC.build(wet=0.1)
    for nm in ("ArchBeyond", "Yard", "RangeSRoof"):
        sc.drop(nm)
    passage()
    C.box_mesh("Yard", (70, 70, 0.2), (7, 6, -0.11), C.M("packed_earth", scale=0.5, val=0.3))
    sc.cobble_field("Cobbles", -5.6, 13.8, 0.3, 11.6, salt=620, wet=0.3)
    # the iron peg, the satchel, the bench and the message
    pg = KD.peg("SatchelPeg", length=0.14)
    pg.location = PEG
    pg.rotation_euler = (0, 0, math.radians(180))
    sa = KP.messenger_satchel("Satchel")
    sa.scale = (1.3, 1.3, 1.3)
    # a paler russet hide than the prop's, so it stands out by moonlight
    for o in [sa] + list(sa.children_recursive):
        for i, m in enumerate(o.data.materials if o.type == "MESH" else []):
            if m and m.name.startswith("tack"):
                o.data.materials[i] = C.M("tack", tint=(0.85, 0.50, 0.28))
    sa.rotation_euler = (0, math.radians(3), 0)
    sa.location = (PEG.x, PEG.y - 0.10, PEG.z - (0.42 + 0.26) * 1.3)
    bn = KD.bench("Bench", length=1.6, h=0.45, salt=623)
    bn.location = (PEG.x - 0.25, WY - 0.30, 0.02)
    msg = KP.folded_letter("FakeMsg", W=0.15, D=0.10, broken=False, salt=624, seal_col=(0.50, 0.04, 0.03))
    msg.location = (PEG.x - 0.62, WY - 0.32, 0.47)
    sc.sit_on(msg, 0.472)
    msg.rotation_euler = (0, 0, math.radians(-20))
    br = KD.barrel("Barrel", salt=625)
    br.location = (3.2, 7.6, 0.02)
    sc.leafy("TreeCrown", per=5000, size=0.06, colour=(0.07, 0.10, 0.04), salt=5)
    C.light("moon", sun_turn=118.0, photo=False, elev=26.0)
    C.sun_lamp(118.0, 26.0, energy=1.1, colour=(0.62, 0.74, 1.0), name="MoonKey")
    sc.cloudy_sky((0.035, 0.05, 0.09), (0.008, 0.015, 0.04), (0.17, 0.20, 0.26), cover=0.5, scale=5.0, top=0.5, seed=7.4, moon=(118.0, 26.0))
    sc.area("PassFill", (-6.5, 5.2, 3.2), (-2.5, 6.0, 1.0), 5.0, (0.45, 0.58, 1.0), (2.0, 2.0))
    C.haze(0.003, (0.5, 0.6, 0.9), 0.4, box=((-7.7, 0.5, 0.06), (13.9, 11.9, 9.0)))
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - (PEG + Vector((0, 0, -0.5)))).length, fstop=3.5)


def main():
    C.parse_args()
    build()
    C.save_still("D11")
    C.write_log("s_d11")


main()
