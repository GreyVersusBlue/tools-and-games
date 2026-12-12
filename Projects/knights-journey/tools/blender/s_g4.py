"""S-G4: The Unstrung Bow. Set: training-yard. Light: overcast. Lens: normal."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix, Vector

import common as C
import kit_arch as KA
import kit_v2 as V2
import kit_v3 as V3
import kit_b5 as B5
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import courtyard as CY
from sets import forest_edge as FE
from sets import training_yard as TY


EXPOSURE = 1.35
BT = Vector((1.15, 0.9, 0.0))
CAM = (-0.6, -6.9, 1.5)
TARGET = (-0.40, 3.0, 0.72)


def build():
    V2.install()
    TY.build()
    for o in list(bpy.data.objects):
        if o.name.startswith(("Post", "PPost", "Practice", "PostArm")):
            bpy.data.objects.remove(o, do_unlink=True)
    b = B5.butt("Butt")
    b.location = BT
    b.rotation_euler = (math.radians(-3), math.radians(2), math.radians(8))
    oak = C.M("oak", age="worn", scale=1.4)
    # a run of fence near at hand: bow, quiver, sword
    xs = (-2.35, -0.60)
    for k, x in enumerate(xs):
        p = C.box_mesh("NPost%d" % k, (0.14, 0.14, 1.35), (x, -1.9, 0.66), oak)
        C.bevel(p, 0.012)
        KP.displace(p, 0.02, 0.3, salt=1950 + k, levels=3)
    for z in (0.50, 1.08):
        q = C.box_mesh("NRail%d" % int(z * 100), (4.2, 0.06, 0.11), (-2.35, -1.80, z), oak)
        KP.displace(q, 0.015, 0.4, salt=int(z * 10), levels=4)
    bw = B5.longbow("Bow")
    bw.location = (-1.45, -2.28, 0.0)
    bw.rotation_euler = (math.radians(-15.5), math.radians(7), 0)
    KD.peg("QPeg", 0.10).location = (-2.35, -1.97, 1.18)
    qv = B5.quiver("Quiver")
    qv.location = (-2.35, -2.04, 1.22)
    sw = KP.arming_sword("Shiny", polished=True)
    sw.rotation_euler = (0, math.radians(90), math.radians(8))
    sw.location = (-0.36, -2.12, 0.5)
    sc.sit_on(sw, 0.0)
    sw.rotation_euler = (math.radians(0), math.radians(99), math.radians(96))
    # a worn path to the butt; neglect everywhere else
    path = [(-0.4 + 0.7 * t + 0.12 * math.sin(5 * t), -9.0 + 9.4 * t) for t in np.linspace(0, 1, 40)]
    sc.track_band("Path", path, width=0.62, z=0.022, mat=C.M("packed_earth", scale=0.5, val=0.68), salt=1952)
    onp = lambda x, y: abs(x - (-0.4 + 0.7 * (y + 9) / 9.4)) < 0.40 and y < 0.3
    V2.verge((-9.0, 9.0, -3.2, 8.5), 1500, 1953, flowers=0.05, avoid=onp, scale=(0.5, 1.1))
    r = C.rng(1954)
    for k in range(46):
        V2.piece(("grass_medium_02", "nettle_plant", "dandelion_01")[k % 3], k, (BT.x + r.uniform(-0.85, 0.85), BT.y + r.uniform(-0.15, 0.9), 0), r.uniform(0, 6), r.uniform(0.6, 1.1))
    for k in range(18):
        V2.piece("grass_medium_02", k, (xs[k % 2] + r.uniform(-0.25, 0.25), -1.9 + r.uniform(-0.2, 0.2), 0), r.uniform(0, 6), r.uniform(0.8, 1.3))
    B5.bare_tree("BareTree", (6.8, 10.8, 0), 9.5, 1955)
    C.light("overcast", sun_turn=200.0, photo=False)
    sc.cloudy_sky((0.62, 0.65, 0.69), (0.42, 0.46, 0.52), (0.72, 0.74, 0.77), cover=0.75, scale=1.6, seed=6.0, top=0.4)
    sc.area("Key", (-6.0, -7.0, 6.0), (-0.5, -0.5, 0.6), 420.0, (0.92, 0.95, 1.0), (4.0, 4.0))
    sc.cam("normal", CAM, TARGET, (-0.8, -1.0, 0.9), 5.6)


sc.run("G4", "s_g4", EXPOSURE, build)
