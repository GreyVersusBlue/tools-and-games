"""S-E3: The Stirrups Adjusted. Set: training-yard. Light: overcast. Lens: table.
At saddle-rack height beside the rail: a saddle with its stirrup leathers
just pulled up, the spare strap end hanging, reins over the pommel with a
dark polished grip patch; punch and spare strap on the rail; mounting
block, bucket; a second saddle blurred; a limp plain pennant over the far
gate."""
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
from sets import training_yard as TY
from sets import new_b4 as N

EXPOSURE = 1.6
RACK = Vector((-6.0, -TY.RY - 0.9, 0.0))
TOP = 1.07
CAM = (RACK.x - 0.35, RACK.y - 1.95, 1.25)
TARGET = (RACK.x + 0.13, RACK.y + 0.1, 0.97)


def build():
    V2.install()
    TY.build()
    oak = C.M("oak", age="worn", scale=1.4)
    for s in (-1, 1):
        lg = C.box_mesh("RackLeg%d" % s, (0.1, 0.1, 1.0), (RACK.x + s * 0.42, RACK.y, 0.5), oak)
        C.bevel(lg, 0.01)
    bm = C.box_mesh("RackBeam", (1.15, 0.14, 0.12), (RACK.x, RACK.y, 1.0), oak)
    C.bevel(bm, 0.03)
    sd = sc.saddle("Saddle", stirrups=False)
    near = KP.group("Near", V2.stirrup("SNear", -1, drop=0.34, holes=4, tail=0.30))
    far = KP.group("Far", V2.stirrup("SFar", 1, drop=0.34))
    for o in (sd, near, far):
        o.location = (RACK.x, RACK.y, TOP)
    # reins over the pommel, one stretch gripped dark and shiny
    rein = C.M("worn_leather", tint=(0.40, 0.21, 0.09))
    shiny = C.M("worn_leather", tint=(0.035, 0.018, 0.009)).copy()
    bs = next(n for n in shiny.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for l in list(bs.inputs["Roughness"].links):
        shiny.node_tree.links.remove(l)
    bs.inputs["Roughness"].default_value = 0.16
    pom = Vector((RACK.x + 0.27, RACK.y, TOP + 0.20))
    q = KP.catmull([pom + Vector(v) for v in ((0.02, 0.16, -0.16), (0.0, 0.07, 0.01), (0.0, -0.05, 0.02), (0.02, -0.16, -0.10), (0.05, -0.235, -0.26),
                                              (0.13, -0.27, -0.38), (0.22, -0.25, -0.33), (0.24, -0.18, -0.16), (0.16, -0.10, 0.0), (0.06, 0.0, 0.03), (0.02, 0.12, -0.06))], 8)
    a, b = 35, 50
    for nm, seg, m, w in (("A", q[:a + 1], rein, 0.021), ("Patch", q[a:b + 1], shiny, 0.0235), ("B", q[b:], rein, 0.021)):
        KP.strip("Rein" + nm, [tuple(p) for p in seg], w, 0.004, m, up=(0.5, -0.2, 0.85))
    # ring fence rail behind: punch and spare strap
    rl = Vector((RACK.x + 0.15, -TY.RY + 0.09, 1.21))
    KP.strip("SpareStrap", [rl + Vector(v) for v in ((-0.3, 0, 0.004), (0.0, -0.01, 0.004), (0.25, 0.0, 0.004), (0.33, -0.05, -0.05), (0.34, -0.055, -0.3))],
             0.03, 0.004, C.M("worn_leather", tint=(0.36, 0.18, 0.075)), up=(0, 1, 0.2))
    pun = C.lathe("Punch", [(0, 0), (0.008, 0), (0.008, 0.06), (0.016, 0.07), (0.016, 0.16), (0, 0.17)], 16, C.M("iron"), True)
    pun.rotation_euler = (0, math.radians(90), math.radians(10))
    pun.location = (rl.x + 0.45, rl.y - 0.02, rl.z + 0.018)
    blk = C.box_mesh("MountBlock", (0.7, 0.5, 0.45), (RACK.x + 1.5, RACK.y + 0.45, 0.225), C.M("oak", age="dark", scale=1.2))
    C.bevel(blk, 0.02)
    KM.place("wooden_bucket_01", (RACK.x + 1.5, RACK.y + 0.45, 0.45), 0.4, 0.9)
    sd2 = sc.saddle("Saddle2")
    sd2.location = (RACK.x + 4.2, TY.RY + 0.09 - 6.0, 1.21)
    C.box_mesh("FarRack", (1.2, 0.12, 0.12), (RACK.x + 4.2, TY.RY + 0.09 - 6.0, 1.15), oak)
    for s in (-1, 1):
        C.box_mesh("FarRackLeg%d" % s, (0.1, 0.1, 1.1), (RACK.x + 4.2 + s * 0.5, TY.RY + 0.09 - 6.0, 0.55), oak)
    N.pennant("GatePen", (RACK.x + 5.5, TY.RY + 0.5), 4.2, (0.08, 0.26, 0.11), limp=True, salt=843)
    C.light("overcast", sun_turn=200.0)
    sc.area("SoftKey", (RACK.x - 2.0, RACK.y - 2.2, 3.0), (RACK.x, RACK.y, 1.0), 45.0, (0.92, 0.95, 1.0), (1.6, 1.6))
    sc.cam("table", CAM, TARGET, RACK + Vector((0.1, -0.26, 0.9)), 3.5)


sc.run("E3", "s_e3", EXPOSURE, build)
