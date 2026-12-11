"""S-START: The Gate at Morning. Set: courtyard. Light: day. Lens: wide.

Camera just inside the gatehouse arch at knee height, looking north across
the cobbled courtyard. The open gate leaves frame the sides; three doorways
wait at the far side: the stable (hay at its sill), the kitchen (smoke from
its chimney), the stair arch (a messenger's satchel on a peg). The boy's
worn travel bag sits on the cobbles in the lower middle. Tiny helmeted
guards on the wall walk catch the sun.

    blender -b --factory-startup -P scripts/s_start.py -- --preview
    blender -b --factory-startup -P scripts/s_start.py -- --final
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
import kit_terrain as KT
from sets import courtyard as CY

SUN_TURN = -104.0     # mid-morning sun low behind the left shoulder: the gatehouse and west range
SUN_ELEV = 33.0       # throw long shadow shapes across the yard, the far range takes it at an angle
CAM = (0.0, -1.0, 0.55)
TARGET = (0.0, 30.0, 4.6)


def dress(P, cam):
    # the travel bag, set down on the cobbles
    bag = KP.worn_travel_bag("TravelBag", strap="slack")
    bag.location = (0.35, 4.4, 0.0)
    bag.rotation_euler = (0, 0, math.radians(-24))
    # the gates, open into the courtyard
    CY.gate_leaves(96.0)
    # stable: hay spilling over the sill and out across the cobbles
    st = P["stable"]
    KD.hay_scatter("StableHay", (st.x + 0.6, st.y - 1.6, 0), 2.6, 9000, salt=3, heap=0.08, stretch=(1.3, 0.8))
    hb = KD.hay_bundle("StableHeap", (1.6, 1.2, 0.75), 4500, salt=4)
    hb.location = (st.x - 0.1, st.y + 0.1, 0)
    hb2 = KD.hay_bundle("StableHeap2", (1.0, 0.8, 0.5), 2500, salt=8)
    hb2.location = (st.x - 2.2, st.y - 0.6, 0)
    pf = KD.pitchfork("Fork")
    pf.location = (st.x + 1.6, st.y - 0.25, 0)
    pf.rotation_euler = (0, math.radians(-72), math.radians(95))
    # kitchen: smoke threading up from the chimney, barrels by the door
    ct = P["chimney_top"]
    KT.smoke("KitchenSmoke", (ct.x, ct.y, ct.z - 0.2), height=6.0, width=1.3, drift=(2.2, 0.4), density=1.6,
             colour=(0.78, 0.78, 0.78))
    # the hearth's glow deep inside the open kitchen door
    kk = P["kitchen"]
    C.fire_light("KitchenGlow", (kk.x + 0.3, kk.y + 0.72, 0.5), 60.0, 0.3)
    k = P["kitchen"]
    for i, (dx, dy) in enumerate(((-1.6, -0.6), (-2.35, -0.4), (2.0, -0.7))):
        b = KD.barrel("KBarrel%d" % i, salt=10 + i)
        b.location = (k.x + dx, k.y + dy, 0)
    bk = KD.bucket("KBucket", salt=14)
    bk.location = (k.x + 1.3, k.y - 1.0, 0)
    bn = KD.bench("KBench")
    bn.location = (k.x + 3.0, k.y - 0.5, 0)
    # stair arch: the messenger's satchel on a peg beside it
    sp = P["stair_peg"]
    peg = KD.peg("StairPeg")
    peg.location = (sp.x, sp.y, sp.z)                 # sp is on the tower's south face
    sat = KP.messenger_satchel("MsgSatchel")
    sat.scale = (1.15, 1.15, 1.15)
    sat.location = (sp.x, sp.y - 0.09, sp.z + 0.02 - 0.42 * 1.15 - 0.26 * 1.15)
    # straw wisps across the cobbles, never heaped in the bottom strip
    r = C.rng(5)
    KD.wisps("Wisps", [(r.uniform(-7, 7), r.uniform(1.0, 20.0)) for _ in range(40)], salt=6)
    # a handcart and sacks by the east shed
    for i in range(3):
        s = KD.sack("ESack%d" % i, salt=20 + i)
        s.location = (11.5 + i * 0.5, 9.0 + (i % 2) * 0.4, 0)
    # guards on the wall walk, far above
    CY.guards(cam, [(-6.1, 30.7, math.pi), (6.7, 30.6, math.pi * 0.9), (-10.9, 30.8, math.pi * 1.1)])


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=C.LIGHT["day"]["exposure"])
    P = CY.build(fine=(-3.0, 3.5, -1.5, 5.0))
    cam = C.camera("wide", CAM, TARGET)
    dress(P, cam)
    # the sky photo keeps its clouds but loses its 48-degree sun; one sun lamp
    # at 24 degrees is the key light
    C.light("day", sun_turn=SUN_TURN, clip=4.0)
    C.sun_lamp(SUN_TURN, SUN_ELEV, energy=5.0, colour=(1.0, 0.91, 0.78))
    C.haze(0.0012, (0.86, 0.86, 0.88), 0.5, box=((-20, -8, 0), (20, 36, 30)))
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("START")
    C.write_log("s_start")


main()
