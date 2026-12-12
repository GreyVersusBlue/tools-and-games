"""S-F1: Winner's Ribbon at the Lists. Set: tournament-field. Light: dawn. Lens: long.
Low at the end of the barrier rail with an 85 mm lens, looking along the
rail into the empty riding ring: a plain blue silk ribbon hanging from a
rail post, sharp, rimmed by low sun from the far side; empty stands and
pavilions soft in pale mist; a single line of hoofprints; a dark horse
standing very small and side-on at the far end."""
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
from sets import new_b4 as N

EXPOSURE = -0.95
POST = Vector((-40.0, 0.0, 0.0))
CAM = (-42.9, -0.62, 1.16)
TARGET = (-20.0, 1.55, 0.72)


def ribbon():
    """A plain blue silk ribbon tied round the post top in a bow with two
    long swallow-tailed ends."""
    mat = C.M("ribbon", colour=(0.012, 0.04, 0.26))
    x, y, _ = POST
    z = 1.17
    s = 0.072
    sq = [(x - s, y - s, z), (x + s, y - s, z + 0.01), (x + s, y + s, z), (x - s, y + s, z - 0.005), (x - s, y - s, z)]
    KP.strip("RibbonWrap", sq, 0.05, 0.002, mat, up=(0, 0, 1), smooth=False)
    fx = x - s - 0.012
    for k, sg in enumerate((-1, 1)):
        loop = [Vector((fx, y, z)), Vector((fx - 0.02, y + sg * 0.05, z + 0.035)), Vector((fx - 0.028, y + sg * 0.11, z + 0.02)),
                Vector((fx - 0.012, y + sg * 0.11, z - 0.02)), Vector((fx - 0.004, y + sg * 0.05, z - 0.008)), Vector((fx, y, z))]
        KP.strip("Loop%d" % k, [tuple(p) for p in KP.catmull(loop, 6)], 0.042, 0.0015, mat, up=(1, 0, 0.35))
        ln = 0.42 - 0.09 * k
        n = 22
        vs, fs = [], []
        for i in range(n + 1):
            t = i / n
            cx = fx - 0.012 - 0.018 * math.sin(t * 5 + k)
            cy = y + sg * (0.012 + 0.075 * t ** 0.8) + 0.010 * math.sin(t * 7 + 2 * k)
            tw = 0.5 * math.sin(t * 4 + k * 2)
            for e in (-1, 0, 1):
                w = 0.024 * e
                zz = z - 0.01 - ln * t - (0.030 if i == n and e != 0 else 0.0)
                vs.append((cx + w * math.sin(tw), cy + w * math.cos(tw), zz))
        for i in range(n):
            for e in (0, 1):
                a = i * 3 + e
                fs.append((a, a + 1, a + 4, a + 3))
        o = C.mesh_object("Tail%d" % k, vs, fs, mat, True)
        C.add_mod(o, "SOLIDIFY", thickness=0.0012)
        C.subsurf(o, 1)
    kn = C.lathe("Knot", [(0, -0.018), (0.016, -0.014), (0.02, 0), (0.016, 0.014), (0, 0.018)], 16, mat, True)
    kn.location = (fx - 0.006, y, z)


def build():
    V2.install()
    N.WIND = (0.2, -1.0, 0.0)
    N.tournament_field()
    ribbon()
    iron = C.M("iron", kind="forged")
    for k in range(4):
        for z in (0.55, 0.82, 1.22):
            nl = C.lathe("Nail%d_%d" % (k, int(z * 100)), [(0, 0), (0.012, 0), (0.006, 0.008), (0, 0.009)], 8, iron)
            nl.rotation_euler = (math.pi / 2, 0, 0)
            nl.location = (-40 + 2 * k + 0.02, -0.062, z)
    path = [(-39.0 + k * 1.6, -2.2 + 0.25 * math.sin(k * 0.4)) for k in range(44)]
    sc.hoof_prints("Line", path, mat=C.M("packed_earth", scale=0.9, val=0.4), spacing=0.6, salt=1310, z=0.012)
    hs = KF.horse("FarHorse", coat="black", height=1.6, head_down=0.3)
    hs.location = (24.0, -2.4, 0)
    hs.rotation_euler = (0, 0, math.radians(92))
    C.light("dawn", sun_turn=62.0, photo=False, elev=7.0)
    C.sun_lamp(62.0, 8.0, energy=2.6, colour=(1.0, 0.72, 0.46), name="LowSun")
    sc.cloudy_sky((0.95, 0.74, 0.55), (0.34, 0.46, 0.66), (0.98, 0.80, 0.68), cover=0.45, scale=2.0, seed=4.0, top=0.35)
    C.haze(0.0035, (0.95, 0.88, 0.84), 0.6, box=((-34, -90, 0.05), (160, 120, 5.0)))
    sc.cam("long", CAM, TARGET, POST + Vector((-0.08, 0, 1.0)), 4.0)


sc.run("F1", "s_f1", EXPOSURE, build)
