"""Set: the armory (from S-D3). Stone room x 0..7, y 0..5.5, ceiling 3.2;
a window in the south wall x 0.6..2.6, z 1.0..2.4; forge hearth and hood
in the north-east corner; sword rack and belt pegs on the north wall."""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

X0, X1, Y0, Y1, H = 0.0, 7.0, 0.0, 5.5, 3.2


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


def build(forge=30.0, rack=True):
    stone = C.M("limestone", scale=0.45, val=0.95)
    KA.room(X0, X1, Y0, Y1, H, stone, C.M("flagstone", scale=0.5, val=0.85), C.M("planks", kind="old", scale=0.5, val=0.6),
            window=("S", 0.6, 1.0, 2.6, 2.4), thick=0.5)
    oak = C.M("oak", age="dark")
    for k in range(5):
        C.box_mesh("Beam%d" % k, (0.22, Y1 - Y0, 0.24), (0.7 + k * 1.4, (Y0 + Y1) / 2, H - 0.12), oak)
    if rack:
        C.box_mesh("RackBase", (1.4, 0.3, 0.08), (4.6, Y1 - 0.2, 0.04), oak)
        C.box_mesh("RackBar", (1.4, 0.06, 0.06), (4.6, Y1 - 0.12, 0.85), oak)
    C.box_mesh("ForgeHearth", (0.9, 0.7, 0.7), (X1 - 0.55, Y1 - 0.4, 0.35), C.M("limestone", scale=0.3, val=0.6))
    KP.displace(C.box_mesh("Coals", (0.6, 0.45, 0.05), (X1 - 0.55, Y1 - 0.4, 0.72), C.M("flame", colour=(1.0, 0.22, 0.03), strength=1.5)),
                0.03, 0.08, salt=449)
    C.mesh_object("ForgeHood", [(X1 - 1.1, Y1, 2.9), (X1, Y1, 2.9), (X1, Y1 - 0.8, 1.7), (X1 - 1.0, Y1 - 0.8, 1.7)], [(0, 1, 2, 3)],
                  C.M("limestone", scale=0.3, val=0.5))
    C.fire_light("ForgeGlow", (X1 - 0.55, Y1 - 0.4, 0.95), forge, 0.3, (1.0, 0.38, 0.10))
