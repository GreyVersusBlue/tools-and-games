"""S-D11: The Messenger's Satchel. Set: messenger-ways (the messenger courtyard). Light: moon. Lens: normal.

The empty messenger courtyard at night under a cold moon. On the west
wall, beside the dressed stone archway, a leather satchel with a buckled
flap hangs from an iron peg, sharp; under it a worn bench, and on the
bench a folded message closed with a blank blob of wax. The cobbles are
wet and catch glints of moonlight. A barrel stands by the arch, a small
tree by the south range. Above the wall, far off, the silhouette of a
guard tower against the night sky. No warm light anywhere.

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
import kit_dressing as KD
import kit_props as KP
import sc
from sets import messenger_court as MC

EXPOSURE = 1.9
PEG = Vector((0.0, 7.4, 1.62))
CAM = (3.0, 5.4, 1.42)
TARGET = (0.0, 6.5, 0.92)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MC.build(wet=0.7)
    # puddles in the hollows of the cobbles
    for k, (x, y, r) in enumerate(((1.6, 6.2, 0.5), (2.4, 4.6, 0.35), (1.1, 8.4, 0.4))):
        KD.puddle("Puddle%d" % k, r=r, salt=620 + k, z=0.004).location = (x, y, 0)
    # the iron peg, the satchel, the bench and the message
    pg = KD.peg("SatchelPeg", length=0.14)
    pg.location = PEG
    pg.rotation_euler = (0, 0, math.radians(-90))
    sa = KP.messenger_satchel("Satchel")
    sa.rotation_euler = (0, 0, math.radians(-90))
    sa.location = (PEG.x + 0.10, PEG.y, PEG.z - 0.42 - 0.26)
    bn = KD.bench("Bench", length=1.5, h=0.45, salt=623)
    bn.location = (0.32, PEG.y, 0)
    bn.rotation_euler = (0, 0, math.radians(90))
    msg = KP.folded_letter("FakeMsg", W=0.15, D=0.10, broken=False, salt=624, seal_col=(0.50, 0.04, 0.03))
    msg.location = (0.36, PEG.y - 0.35, 0.47)
    sc.sit_on(msg, 0.452)
    msg.rotation_euler = (0, 0, math.radians(70))
    br = KD.barrel("Barrel", salt=625)
    br.location = (0.55, MC.ARCH[0] - 0.6, 0)
    # a far guard tower beyond the west wall, a silhouette
    st = C.M("limestone", scale=0.8, val=0.18)
    sc.drop("ArchBeyond")
    C.box_mesh("FarGround", (600.0, 600.0, 0.2), (-200.0, 0.0, -0.16), C.M("packed_earth", scale=0.4, val=0.5))
    C.box_mesh("FarTower", (8.0, 8.0, 40.0), (-120.0, 4.6, 20.0), st)
    for k in range(4):
        C.box_mesh("FarMer%d" % k, (1.4, 8.0, 2.0), (-120.0, 1.4 + k * 2.1, 41.0), st)
    C.light("moon", sun_turn=-80.0, photo=False, elev=22.0)
    C.sun_lamp(95.0, 30.0, energy=0.75, colour=(0.62, 0.72, 1.0), name="MoonKey")
    C.haze(0.003, (0.5, 0.6, 0.9), 0.4)
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - (PEG + Vector((0.1, 0, -0.6)))).length, fstop=2.8)


def main():
    C.parse_args()
    build()
    C.save_still("D11")
    C.write_log("s_d11")


main()
