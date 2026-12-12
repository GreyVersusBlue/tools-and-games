"""S-G9: Behind the Old Oak. Set: forest-edge. Light: moon. Lens: wide."""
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
from sets import new_b4 as N



EXPOSURE = 2.5
OAK = Vector((2.0, 2.9, 0.0))
CAM = (-1.15, -1.9, 0.50)
TARGET = (0.0, 6.0, 1.75)


def path(y):
    return -1.5 - 0.10 * y + 0.9 * np.sin(y * 0.16)


def build():
    V2.install()
    FE.floor(path)
    FE.oak("Oak", OAK, R=0.95, salt=21)
    FE.litter((-7.0, 7.0, 3.2, 16.0), 330, path, 1981)
    FE.litter((-5.0, -2.2, -0.5, 3.2), 40, path, 1987)
    FE.leaves((-2.4, 2.6, -1.8, 3.0), 5200, path, 1982, size=0.030)
    FE.wood(46, x=(-26, 26), y=(9, 44), path=path, salt=1983, clear=3.2)
    for k, (x, y) in enumerate(((-4.0, 5.5), (5.6, 6.2), (-5.5, 10.0))):
        B5.bare_tree("Bare%d" % k, (x, y, 0), 9.0, 1984 + k)
    r = C.rng(1985)
    FE.acorns([(x, y, float(FE.height(np.float64(x), np.float64(y), path)) + 0.012) for x, y in [(-0.75 + r.uniform(0, 1.3), -0.95 + r.uniform(0, 1.5)) for _ in range(26)]], 2)
    bg = KP.worn_travel_bag("MessengerBag", strap="slack")
    bg.scale = (1.15,) * 3
    bg.rotation_euler = (0, 0, math.radians(-30))
    bx, by = -0.02, 0.95
    bg.location = (bx, by, float(FE.height(np.float64(bx), np.float64(by), path)) + 0.02)
    # the tower on its hill, one lantern
    hill = C.mesh_object("Hill", [(x * 1.3, y, z * 1.6) for x, y, z in N._hill()], N._hill_faces(), C.M("meadow"), True)
    hill.location = (-9.0, 92.0, 0)
    KA.tower("FarTower", 5.0, 5.0, 15.0, C.M("dark", colour=(0.02, 0.022, 0.03)), loc=(-9.0, 92.0, 5.0))
    C.box_mesh("FarLamp", (0.75, 0.1, 1.0), (-9.3, 89.4, 10.6), sc.glow_mat((1.0, 0.55, 0.18), 14.0))
    C.light("moon", sun_turn=332.0, photo=False)
    C.sun_lamp(318.0, 32.0, energy=1.6, colour=(0.62, 0.75, 1.0), name="Moon")
    sc.cloudy_sky((0.10, 0.14, 0.24), (0.015, 0.028, 0.075), (0.11, 0.14, 0.21), cover=0.45, scale=2.4, seed=8.0, top=0.5, moon=(352.0, 24.0))
    sc.area("BagMoon", (-2.6, -0.8, 3.2), (0.2, 1.0, 0.2), 80.0, (0.66, 0.78, 1.0), (1.2, 1.2))
    C.haze(0.022, (0.60, 0.70, 0.95), 0.45, box=((-60, 7.0, -0.5), (60, 62, 3.4)))
    sc.cam("wide", CAM, TARGET, (bx, by, 0.2), 5.6)


sc.run("G9", "s_g9", EXPOSURE, build)
