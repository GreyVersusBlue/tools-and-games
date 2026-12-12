"""S-D9: Crates in the Dusk. Set: messenger-ways (the messenger courtyard). Light: dusk. Lens: normal (Devon's redo; was long).

From the south-west of the courtyard toward the foot of the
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

EXPOSURE = 1.1
STACK = Vector((8.5, 9.35, 0.02))
CAM = (3.75, 3.95, 1.5)
TARGET = (8.5, 9.8, 1.40)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MC.WALL_H = 2.9
    MC.build()
    sc.drop("ArchBeyond")
    sc.drop("Yard")
    C.box_mesh("Yard", (60, 60, 0.2), (7, 6, -0.11), C.M("packed_earth", scale=0.5, val=0.35))
    sc.cobble_field("Cobbles", 2.0, 13.5, 3.0, 12.0, salt=609, wet=0.15)
    sizes = [((0.85, 0.6, 0.55), (0, 0, 0), 4), ((0.85, 0.6, 0.55), (0.95, 0.08, 0), -5), ((0.7, 0.55, 0.45), (0.15, 0.03, 0.55), 12),
             ((0.75, 0.55, 0.5), (-0.35, -0.95, 0), 24)]
    for k, (sz, off, rz) in enumerate(sizes):
        cr = KD.crate("Crate%d" % k, size=sz, salt=610 + k, rope=True, seal=True)
        cr.location = STACK + Vector(off)
        cr.rotation_euler = (0, 0, math.radians(rz))
    # horn lantern on the right-hand crate, so it lights the cloak and satchel
    lp = STACK + Vector((0.92, -0.06, 0.55))
    ln = KP.signal_lantern("Lantern")
    ln.location = lp
    C.fire_light("LanternGlow", tuple(lp + Vector((0.0, -0.12, 0.16))), 34.0, 0.05, (1.0, 0.55, 0.22))

    # the empty cloak thrown over the front crate: flat on the lid, spilling
    # in folds down its near side and pooling on the cobbles
    def fn(x, y):
        d = (y + 0.5) * 1.35                        # run of cloth from the back edge of the lid
        wob = 0.022 * math.sin(x * 17 + 1.0) + 0.012 * math.sin(x * 37)
        if d < 0.50:
            return (x * 0.86 + 0.02 * math.sin(d * 9), 0.22 - d, 0.515 + 0.012 * math.sin(x * 13 + d * 8) + 0.01 * math.sin(d * 21))
        d2 = d - 0.50
        if d2 < 0.46:
            t = d2 / 0.46
            return (x * (0.86 + 0.18 * t), -0.295 - 0.05 * t + wob * (0.4 + 1.6 * t), 0.50 - d2)
        d3 = d2 - 0.46
        return (x * (1.04 + 0.5 * d3), -0.35 - d3 * 0.8 + wob * 1.6, 0.045 + 0.02 * abs(math.sin(x * 19 + d3 * 20)))
    cl = KP.sheet("Cloak", 0.84, 1.0, 70, 80, C.M("wool", colour=(0.16, 0.035, 0.025), scale=4.0), fn, thick=0.006)
    cl.location = STACK + Vector((-0.35, -0.95, 0))
    cl.rotation_euler = (0, 0, math.radians(24))
    # the satchel dropped on the cobbles, its strap trailing
    sa = KP.messenger_satchel("Satchel")
    sa.rotation_euler = (math.radians(-72), 0, math.radians(-24))
    sa.location = STACK + Vector((0.55, -1.25, 0.0))
    sc.sit_on(sa, 0.035)
    sa.scale = (1.25, 1.25, 1.25)
    C.light("dusk", sun_turn=270.0, photo=False, elev=-1.0)
    sc.cloudy_sky((0.30, 0.22, 0.26), (0.035, 0.065, 0.17), (0.22, 0.17, 0.22), cover=0.5, scale=5.0, top=0.42, seed=3.1)
    sc.area("DuskFill", (4.0, 3.0, 9.0), tuple(STACK), 420.0, (0.48, 0.62, 1.0), (8.0, 8.0))
    C.haze(0.004, (0.55, 0.62, 0.85), 0.3, box=((-3, -3, 0.06), (13.9, 11.9, 9.0)))
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - (STACK + Vector((-0.3, -1.1, 0.4)))).length, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("D9")
    C.write_log("s_d9")


main()
