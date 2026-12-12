"""S-G3: One Slow Cut. Set: training-yard. Light: dusk. Lens: long."""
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


EXPOSURE = -0.35
SW = Vector((0.75, 1.62, 0.0))
CAM = (-6.2, -0.55, 0.42)
TARGET = (0.4, 2.02, 0.60)


def build():
    V2.install()
    TY.build()
    for o in list(bpy.data.objects):
        if o.name.startswith(("CurtainE", "MerE")):
            bpy.data.objects.remove(o, do_unlink=True)
    C.box_mesh("Beyond", (400, 400, 0.2), (214, 0, -0.16), C.M("meadow"))
    V2.tree((46.0, 9.5, -0.1), 9.0, 1, 0.5)
    V2.woods(95, 130, -50, 70, 40, (8, 12), 1941)
    sw = KP.arming_sword("Steel", polished=True)
    sw.rotation_euler = (0, math.radians(90), math.radians(14))
    sw.location = SW
    sc.sit_on(sw, -0.13)
    m = C.lathe("SandLip", [(0.018, 0.004), (0.045, 0.016), (0.085, 0.004), (0.12, 0.0)], 40, C.M("packed_earth", scale=0.8, val=0.6), True, jitter=0.2, salt=3)
    m.location = SW
    # the post it stands beside is the middle one at (0, 2.5)
    pr = sc.practice_sword("WoodSword")
    pr.location = (-0.10, 2.16, 0.0)
    pr.rotation_euler = (math.radians(-13), 0, math.radians(80))
    # one slow cut: a curved scrape, and where the feet stood
    arc = [(-1.4 + 1.15 * math.cos(a), 1.75 + 1.15 * math.sin(a)) for a in np.linspace(-1.5, 1.2, 40)]
    sc.track_band("Scrape", arc, width=0.075, z=0.006, mat=C.M("packed_earth", scale=0.8, val=0.30), salt=1942)
    sc.track_band("ScrapeLip", [(x * 1.0 + 0.05, y) for x, y in arc], width=0.05, z=0.004, mat=C.M("packed_earth", scale=0.8, val=0.85), salt=1943)
    B5.boot_prints("Feet", [(-1.75, 1.65), (-1.35, 1.70)], stride=0.36, salt=2, spread=0.14)
    KM.place("wooden_bucket_01", (1.5, 1.35, 0), 0.4, 1.0)
    C.light("dusk", sun_turn=72.0, photo=False, elev=5.0)
    C.sun_lamp(70.0, 7.0, energy=3.0, colour=(1.0, 0.55, 0.28), name="Rim")
    sc.cloudy_sky((1.00, 0.50, 0.22), (0.22, 0.15, 0.42), (0.85, 0.42, 0.38), cover=0.30, scale=2.2, seed=5.0, top=0.30)
    sc.area("SkyFill", (-9.0, 4.0, 5.0), (0.3, 2.4, 0.6), 160.0, (0.62, 0.60, 1.0), (5.0, 3.0))
    sc.cam("long", CAM, TARGET, SW + Vector((0, 0, 0.6)), 4.0)


sc.run("G3", "s_g3", EXPOSURE, build)
