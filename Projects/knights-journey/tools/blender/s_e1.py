"""S-E1: The Tournament Gate. Set: tournament-field. Light: day. Lens: wide.

From the training yard's rough timber gate, looking out across the bright
tournament field. On the gate's top rail in the near middle lies a thick
rolled parchment tied with a ribbon. Beyond: the long plank fence of the
tilting lists, timber stands hung with plain bunting, striped pavilions
in plain colours, pennants of single colours snapping in the wind,
trampled grass and sand. No people.

    blender -b --factory-startup -P scripts/s_e1.py -- --preview | --final
"""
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
import kit_props as KP
import sc
from sets import new_b4 as N

EXPOSURE = -0.6
GX = -46.0
RAIL = Vector((GX, 3.8, 1.18))
CAM = (GX - 0.92, 3.95, 1.46)
TARGET = (GX + 20.0, 3.2, -0.6)


def gate():
    """The training yard's gate, its fence running along Y at x = GX."""
    oak = C.M("oak", age="worn", scale=1.2)
    for y in (2.6, 9.0):
        p = C.box_mesh("GatePost%d" % int(y), (0.28, 0.28, 2.6), (GX, y, 1.3), oak)
        C.bevel(p, 0.02)
        KP.displace(p, 0.02, 0.3, salt=int(y), levels=3)
    for z in (0.55, 1.12):
        for a, b in ((-12.0, 2.5), (2.6, 5.6), (9.0, 22.0)):
            r_ = C.box_mesh("YRail%d_%d" % (int(z * 100), int(a)), (0.11, b - a, 0.12), (GX, (a + b) / 2, z), oak)
            C.bevel(r_, 0.015)
            KP.displace(r_, 0.015, 0.4, salt=int(b), levels=4)
    for y in (5.55, 12.0, 15.0, -0.5, -3.5):
        C.box_mesh("YPost%d" % int(y * 10), (0.15, 0.15, 1.4), (GX, y, 0.7), oak)


def build():
    V2.install()
    N.WIND = (0.35, -1.0, 0.0)
    N.tournament_field()
    gate()
    sr = KP.rolled_scroll("EntryScroll", L=0.36, turns=9.0, tone=(0.50, 0.38, 0.21), tie="ribbon", tie_col=(0.03, 0.09, 0.36),
                          seal_r=0.018, salt=810, r_core=0.010)
    sr.location = RAIL
    sr.rotation_euler = (0, 0, math.radians(97))
    V2.verge((GX + 0.5, GX + 14, -4, 14), 2600, 811)
    V2.verge((GX + 0.2, GX + 5, 0, 8), 900, 812)
    C.light("day", sun_turn=155.0, photo=False, elev=36.0)
    sc.cloudy_sky((0.62, 0.74, 0.90), (0.16, 0.34, 0.68), (0.95, 0.95, 0.96), cover=0.48, scale=2.6, seed=3.1)
    sc.cam("wide", CAM, TARGET, RAIL + Vector((0, 0, 0.03)), 8.0)


sc.run("E1", "s_e1", EXPOSURE, build)
