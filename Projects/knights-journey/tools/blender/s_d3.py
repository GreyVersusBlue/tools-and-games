"""S-D3: Armour on the Stand. Set: armory. Light: overcast. Lens: normal.

The armory: a stone room x 0..7, y 0..5.5, ceiling 3.2, a wide window in
the south wall letting in flat grey daylight. In front of the camera a
mail hauberk hangs on a wooden stand, its links catching a soft sheen; a
plain nasal helm sits on a peg on the wall beside it. On the bench below
the window: a polishing cloth left mid-task with a small clay pot of
grease, a whetstone and an oil flask. Leather belts hang from pegs. On
the far wall, sheathed swords stand in a rack. In the far corner a forge
hood with a bed of glowing coals, dim.

    blender -b --factory-startup -P scripts/s_d3.py -- --preview
    blender -b --factory-startup -P scripts/s_d3.py -- --final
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

EXPOSURE = 0.6
X0, X1, Y0, Y1, H = 0.0, 7.0, 0.0, 5.5, 3.2
STAND = Vector((2.6, 2.4, 0.0))
CAM = (0.75, 0.6, 1.55)
TARGET = (4.6, 4.6, 0.95)


def clay_pot(name, r=0.04, h=0.05):
    pot = C.lathe(name, [(0, 0), (r * 0.8, 0), (r, h * 0.5), (r * 0.85, h), (r * 0.7, h), (r * 0.72, h * 0.95), (0, h * 0.95)], 24,
                  C.M("clay", colour=(0.50, 0.30, 0.18)), True)
    grease = C.lathe(name + "_g", [(0, 0), (r * 0.7, 0), (r * 0.5, 0.008), (0, 0.012)], 20, C.M("dark", colour=(0.12, 0.10, 0.06)), True)
    grease.location.z = h * 0.9
    return KP.group(name + "_grp", [pot, grease])


def scabbard_sword(name, salt=0):
    """A sword in a dark leather scabbard standing point down; hilt up."""
    lea = C.M("tack", tint=(0.20, 0.12, 0.07))
    iron = C.M("iron", kind="forged")
    sc_ = C.box_mesh(name + "_scab", (0.055, 0.025, 0.80), (0, 0, 0.40), lea)
    C.bevel(sc_, 0.01)
    grip = C.lathe(name + "_grip", [(0, 0), (0.015, 0), (0.015, 0.11), (0, 0.11)], 12, C.M("tack", tint=(0.30, 0.18, 0.10)))
    grip.location.z = 0.83
    guard = C.box_mesh(name + "_guard", (0.20, 0.025, 0.02), (0, 0, 0.82), iron)
    pom = C.lathe(name + "_pom", [(0, 0), (0.025, 0.0), (0.025, 0.02), (0, 0.02)], 16, iron)
    pom.rotation_euler = (math.pi / 2, 0, 0)
    pom.location = (0, 0.01, 0.955)
    return KP.group(name, [sc_, grip, guard, pom])


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    stone = C.M("limestone", scale=0.45, val=0.95)
    KA.room(X0, X1, Y0, Y1, H, stone, C.M("flagstone", scale=0.5, val=0.85), C.M("planks", kind="old", scale=0.5, val=0.6),
            window=("S", 0.6, 1.0, 2.6, 2.4), thick=0.5)
    oak = C.M("oak", age="dark")
    for k in range(5):
        C.box_mesh("Beam%d" % k, (0.22, Y1 - Y0, 0.24), (0.7 + k * 1.4, (Y0 + Y1) / 2, H - 0.12), oak)
    sky = C.box_mesh("SkyCard", (6.0, 0.1, 5.0), (1.6, -3.0, 2.0), C.M("dark", colour=(0.6, 0.62, 0.64)))
    # the hauberk on its stand
    hb = sc.hauberk_on_stand("Hauberk", salt=440)
    hb.location = STAND
    hb.rotation_euler = (0, 0, math.radians(215))
    # the nasal helm on a peg on the west wall
    pg = KD.peg("HelmPeg", length=0.18)
    pg.location = (3.85, Y1 - 0.02, 1.62)
    pg.rotation_euler = (0, 0, math.radians(180))
    hm = sc.nasal_helm("Helm", salt=441)
    hm.location = (3.85, Y1 - 0.16, 1.50)
    hm.rotation_euler = (0, 0, math.radians(180))
    # bench under the window with the cloth, grease, whetstone, oil flask
    bn = KD.bench("Bench", length=1.8, h=0.5, salt=442)
    bn.location = (3.6, 1.9, 0)
    bn.rotation_euler = (0, 0, math.radians(45))
    pc = KP.armor_polishing_cloth("PolishCloth")
    pc.location = (3.30, 1.60, 0.5)
    gp = clay_pot("Grease")
    gp.location = (3.55, 1.85, 0.5)
    ws = C.box_mesh("Whetstone", (0.18, 0.05, 0.03), (3.80, 2.10, 0.515), C.M("limestone", scale=2.0, val=0.6))
    C.bevel(ws, 0.008)
    fl = C.lathe("OilFlask", [(0, 0), (0.035, 0), (0.04, 0.05), (0.03, 0.09), (0.012, 0.11), (0.012, 0.14), (0, 0.14)], 24,
                 C.M("clay", colour=(0.38, 0.24, 0.14)), True)
    fl.location = (4.00, 2.32, 0.5)
    # belts hanging from pegs on the north wall
    for k in range(4):
        x = 2.7 + k * 0.30
        p = KD.peg("BeltPeg%d" % k)
        p.location = (x, Y1 - 0.02, 1.8)
        p.rotation_euler = (0, 0, math.radians(180))
        KP.strip("Belt%d" % k, [(x - 0.03, Y1 - 0.07, 1.8), (x - 0.05, Y1 - 0.05, 1.3), (x, Y1 - 0.04, 1.05), (x + 0.05, Y1 - 0.05, 1.3),
                                (x + 0.03, Y1 - 0.07, 1.8)], 0.035, 0.004, C.M("tack", tint=(0.36, 0.20, 0.10)), up=(0, 1, 0))
    # sword rack against the north wall
    C.box_mesh("RackBase", (1.4, 0.3, 0.08), (4.6, Y1 - 0.2, 0.04), oak)
    C.box_mesh("RackBar", (1.4, 0.06, 0.06), (4.6, Y1 - 0.12, 0.85), oak)
    for k in range(5):
        sw = scabbard_sword("Sword%d" % k, salt=443 + k)
        sw.location = (4.05 + k * 0.28, Y1 - 0.2, 0.06)
        sw.rotation_euler = (math.radians(8), 0, 0)
    # the forge corner, far and dim (north-west)
    C.box_mesh("ForgeHearth", (0.9, 0.7, 0.7), (X1 - 0.55, Y1 - 0.4, 0.35), C.M("limestone", scale=0.3, val=0.6))
    coals = KP.displace(C.box_mesh("Coals", (0.6, 0.45, 0.05), (X1 - 0.55, Y1 - 0.4, 0.72), C.M("flame", colour=(1.0, 0.22, 0.03), strength=1.5)),
                        0.03, 0.08, salt=449)
    C.mesh_object("ForgeHood", [(X1 - 1.1, Y1, 2.9), (X1, Y1, 2.9), (X1, Y1 - 0.8, 1.7), (X1 - 1.0, Y1 - 0.8, 1.7)], [(0, 1, 2, 3)],
                  C.M("limestone", scale=0.3, val=0.5))
    C.fire_light("ForgeGlow", (X1 - 0.55, Y1 - 0.4, 0.95), 30.0, 0.3, (1.0, 0.38, 0.10))
    C.light("overcast", sun_turn=180.0, photo=False)
    sc.area("WindowSky", (1.6, Y0 + 0.05, 1.7), (2.6, 2.4, 1.0), 260.0, (0.88, 0.92, 1.0), (2.0, 1.4))
    sc.area("CeilBounce", (4.0, 2.5, H - 0.3), (2.6, 2.4, 0.5), 120.0, (0.9, 0.92, 0.96), (2.5, 2.5))
    sc.room_haze(0.006, (0.88, 0.88, 0.9), 0.3, X0, X1, Y0, Y1, H)
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - (STAND + Vector((0, 0, 1.1)))).length, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("D3")
    C.write_log("s_d3")


main()
