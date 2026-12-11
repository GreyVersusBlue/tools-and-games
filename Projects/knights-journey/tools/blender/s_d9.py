"""S-D9: Crates in the Dusk. Set: messenger-ways (the messenger courtyard). Light: dusk. Lens: long.

Long lens from the west side of the courtyard toward the foot of the
guard tower. Stacked heavy crates, nailed shut, roped both ways with a
blob of wax on each knot, stand beside the foot of the stone stair; a horn
lantern burns low on the top crate; a dark cloak lies over one crate,
empty; a leather satchel lies dropped on the cobbles. Behind, the barred
door in the tower's foot. Above the wall, the deep blue dusk.

    blender -b --factory-startup -P scripts/s_d9.py -- --preview
    blender -b --factory-startup -P scripts/s_d9.py -- --final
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

EXPOSURE = 1.6
STACK = Vector((8.6, 9.75, 0.0))
CAM = (8.75, 0.8, 0.30)
TARGET = (9.1, 9.75, 1.35)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MC.WALL_H = 2.4
    MC.build()
    sc.drop("ArchBeyond")
    sizes = [((0.8, 0.6, 0.5), (0, 0, 0), 5), ((0.8, 0.6, 0.5), (0.85, 0.05, 0), -4), ((0.7, 0.55, 0.45), (0.4, 0.0, 0.5), 8),
             ((0.6, 0.5, 0.45), (-0.2, -0.75, 0), 20)]
    crates = []
    for k, (sz, off, rz) in enumerate(sizes):
        cr = KD.crate("Crate%d" % k, size=sz, salt=610 + k, rope=True, seal=True)
        cr.location = STACK + Vector(off)
        cr.rotation_euler = (0, 0, math.radians(rz))
        crates.append(cr)
    # horn lantern on the top crate, burning low
    ln = KP.signal_lantern("Lantern")
    ln.location = STACK + Vector((0.55, 0.05, 0.95))
    C.fire_light("LanternGlow", tuple(STACK + Vector((0.55, 0.05, 1.07))), 14.0, 0.05, (1.0, 0.55, 0.22))
    # the empty cloak laid over the front crate
    def fn(x, y):
        # over a crate top (0.5 high, 0.6 deep): flat on top, falling down the front
        d = y + 0.1
        z = 0.5 + 0.02 * math.sin(x * 14) if d < 0.3 else 0.5 - (d - 0.3) * 1.0
        yy = min(d, 0.3) - 0.3 + 0.03 * math.sin(x * 9)
        return (x * (1 + 0.15 * max(0.0, d - 0.3)), yy - 0.02 * max(0.0, d - 0.3), max(0.02, z))
    cl = KP.sheet("Cloak", 0.95, 0.9, 30, 30, C.M("wool", colour=(0.10, 0.09, 0.08), scale=4.0), fn, thick=0.005)
    cl.location = STACK + Vector((-0.2, -0.75 - 0.05, 0))
    cl.rotation_euler = (0, 0, math.radians(20))
    # the satchel dropped on the cobbles, lying on its back
    sa = KP.messenger_satchel("Satchel")
    sa.rotation_euler = (math.radians(-85), 0, math.radians(30))
    sa.location = STACK + Vector((-1.1, -1.2, 0.0))
    sc.sit_on(sa, 0.0)
    C.light("dusk", sun_turn=270.0, photo=False, elev=0.0)
    sc.area("DuskFill", (8.0, 4.0, 9.0), tuple(STACK), 260.0, (0.50, 0.62, 1.0), (8.0, 8.0))
    C.haze(0.006, (0.55, 0.62, 0.85), 0.3)
    return C.camera("long", CAM, TARGET, focus=(Vector(CAM) - (STACK + Vector((0, 0, 0.5)))).length, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("D9")
    C.write_log("s_d9")


main()
