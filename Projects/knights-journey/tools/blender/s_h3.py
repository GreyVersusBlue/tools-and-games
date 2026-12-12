"""S-H3: A Lantern in the Kitchen Window. Set: kitchen. Light: dusk. Lens: wide.
Across the dim kitchen: a low arched window with its shutters back, one
horn lantern burning on the deep stone sill with a small wooden chess
knight beside it, blue dusk and the faint shapes of festival carts beyond.
The long table with its loaves, the copper pots and the hearth's embers
are half lost in shadow."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_figures as KF
import kit_models as KM
import kit_props as KP
import kit_v2 as V2
import kit_v3 as V3
import sc

import kit_v4 as V4
from sets import kitchen as K

EXPOSURE = 1.7
CAM = (4.85, 2.95, 1.48)
TARGET = (6.85, 0.6, 1.20)
WC, WR, SILL, SPR = 6.05, 0.62, 1.02, 1.72             # window centre, half width, sill, spring


def build():
    V2.install()
    K.build(fire=45.0, steam=False)
    for o in [o.name for o in bpy.data.objects if o.name.startswith(("WinBelow", "WinAbove", "Shut", "WallS", "Flame")) and o.parent is None]:
        sc.drop(o)
    st = V3.rock(tint=(1.0, 0.95, 0.87), val=1.0)
    fn = V3.plane_fn((0, 0, 0), (1, 0, 0), (0, -1, 0))
    V4.wall("South", fn, 2.0, 10.3, 0, K.H, [(WC - WR, SILL, WC + WR, SPR + WR + 0.02)], st, salt=231, depth=0.6, row=(0.17, 0.27), run=(0.26, 0.6))
    V4.arch("WinArch", fn, WC, SPR, WR, thick=0.27, depth=0.64, n=11, salt=233, proud=0.03)
    V3.blocks("SillSlab", [((WC, 0.27, SILL - 0.035), (WR + 0.10, 0.36, 0.045))], V3.rock(tint=(1.0, 0.95, 0.87), val=1.2, vary=0.0, scale=1.3), fn, salt=234, rough=0.002, r=0.015)
    C.box_mesh("UnderSill", (1.5, 0.5, 0.42), (WC, -0.30, 0.715), C.M("mortar", colour=(0.10, 0.09, 0.08)))
    for n_ in ("HearthJamb-1", "HearthJamb1", "HearthLintel", "Hood"):
        o = bpy.data.objects[n_]
        o.data.materials.clear()
        o.data.materials.append(V3.rock(tint=(1.0, 0.95, 0.87), val=0.95, vary=0.0, scale=0.7))
    sc.drop("WallE")
    V4.wall("EastW", V3.plane_fn((K.X1, 0, 0), (0, 1, 0), (1, 0, 0)), 0.0, 7.0, 0, K.H, (), st, salt=235, depth=0.3, row=(0.18, 0.28), run=(0.28, 0.6))
    sc.drop("Floor")
    V4.paving("Pave", 2.0, 10.0, 0.0, 6.0, V3.rock(tint=(1.0, 0.95, 0.88), val=0.7, vary=0.25), salt=237)
    C.box_mesh("UnderWall", (10, 1.2, 0.1), (6, -0.4, -0.07), C.M("mortar", colour=(0.08, 0.07, 0.06)))
    for s in (-1, 1):                                    # shutters back against the wall inside
        sh = sc.rough_boards("Shutter%d" % s, WR - 0.02, SPR + 0.42 - SILL, 0.03, salt=240 + s, straps=2)
        sh.location = (WC + s * (WR + 0.02), 0.04, SILL)
        sh.rotation_euler = (0, 0, math.radians(14 if s > 0 else 166))
    # on the sill
    lp = Vector((WC + 0.10, -0.20, SILL + 0.012))
    ln = KP.signal_lantern("Lantern")
    ln.location = lp
    ln.rotation_euler = (0, 0, math.radians(150))
    ln.scale = (1.55, 1.55, 1.55)
    C.fire_light("LanternIn", tuple(lp + Vector((0.0, 0.17, 0.22))), 60.0, 0.04, (1.0, 0.58, 0.25))
    kn = V4.chess_knight("Knight", H=0.15)
    kn.location = (WC - 0.17, -0.06, SILL + 0.011)
    kn.rotation_euler = (0, 0, math.radians(160))
    # the long table in front, with loaves and platters
    wd = C.M("oak", age="worn", scale=1.2)
    x0, x1, ty, th = 5.75, 8.9, 1.75, 0.76
    for k in range(4):
        b = C.box_mesh("Board%d" % k, (x1 - x0, 0.20, 0.05), ((x0 + x1) / 2, ty - 0.31 + k * 0.208, th - 0.025), wd)
        C.bevel(b, 0.006)
    for x in (x0 + 0.4, x1 - 0.4):
        for s in (-1, 1):
            KP.wire("TLeg%d_%d" % (int(x * 10), s), [(x, ty + s * 0.18, th - 0.05), (x, ty + s * 0.35, 0)], 0.036, wd)
        C.box_mesh("TTr%d" % int(x * 10), (0.09, 0.78, 0.08), (x, ty, th - 0.09), wd)
    r = C.rng(31)
    for k, (x, y, z, R) in enumerate(((6.10, 1.85, 0.035, 0.11), (6.36, 1.72, 0.035, 0.10), (6.22, 1.78, 0.115, 0.095), (7.0, 1.95, 0, 0.12), (7.32, 1.70, 0, 0.11), (7.95, 1.90, 0.035, 0.11), (8.2, 1.75, 0.035, 0.10))):
        lf = KP.loaf("Loaf%d" % k, R=R, H=R * 0.72, salt=50 + k)
        lf.location = (x, y, th + z)
        lf.rotation_euler = (0, 0, r.uniform(0, 3))
    for k, (x, y, R) in enumerate(((6.23, 1.79, 0.27), (8.08, 1.83, 0.27), (6.75, 1.60, 0.12))):
        pl = C.lathe("Platter%d" % k, [(0, 0), (R * 0.7, 0), (R, 0.022), (R, 0.030), (R * 0.68, 0.012), (0, 0.011)], 48, C.M("oak", age="worn", scale=2.0), True)
        pl.location = (x, y, th + 0.001)
    # copper pots nearer the window
    for k, (x, y, z, R) in enumerate(((7.25, 0.75, 1.92, 0.13), (7.62, 0.72, 1.80, 0.16), (8.05, 0.75, 1.95, 0.12), (8.45, 0.72, 1.84, 0.15))):
        p = C.lathe("Copper%d" % k, [(0, 0), (R * 0.85, 0.0), (R, R * 0.2), (R, R * 0.95), (R * 1.05, R), (R * 0.97, R), (R * 0.94, R * 0.2), (0, R * 0.06)], 40, C.M("bronze", tarnish=0.15), True)
        p.location = (x, y, z)
        KP.wire("CopBail%d" % k, [(x + R * math.cos(a), y, z + R * 0.95 + R * 0.9 * math.sin(a)) for a in np.linspace(0, math.pi, 14)], 0.005, C.M("iron"))
        KP.wire("CopLine%d" % k, [(x, y, z + R * 1.85), (x, y, 2.45)], 0.004, C.M("iron"))
    C.box_mesh("PotRail", (1.7, 0.05, 0.05), (7.85, 0.74, 2.46), C.M("iron", kind="forged"))
    for x in (7.15, 8.6):
        KP.wire("RailLine%d" % int(x * 10), [(x, 0.74, 2.46), (x, 0.74, K.H)], 0.008, C.M("iron"))
    # embers
    KP.displace(C.box_mesh("Embers", (0.5, 0.9, 0.08), (K.X1 - 0.55, 3.5, 0.06), C.M("flame", colour=(1.0, 0.22, 0.03), strength=2.0)), 0.04, 0.08, salt=3)
    # outside: the yard at dusk with festival carts
    C.box_mesh("YardOut", (120, 90, 0.1), (6, -46, -0.3), C.M("packed_earth", scale=0.4, val=0.8))
    for k, (x, y, rz) in enumerate(((8.2, -10.5, 25), (12.6, -14.5, -15))):
        w = KD.wagon("Cart%d" % k, salt=60 + k, cover=False)
        w.location = (x, y, -0.25)
        w.rotation_euler = (0, 0, math.radians(rz))
    C.box_mesh("YardWall", (60, 0.6, 3.2), (8, -24, 1.3), C.M("limestone", scale=0.5, val=0.8))
    C.light("dusk", sun_turn=180.0, photo=False, elev=-2.0)
    sc.cloudy_sky((0.085, 0.13, 0.27), (0.015, 0.035, 0.11), (0.10, 0.11, 0.18), cover=0.5, scale=5.0, top=0.42, seed=1.3)
    sc.area("YardBlue", (9, -8, 8), (9, -12, 0), 700.0, (0.42, 0.58, 1.0), (8, 8))
    sc.area("WindowBlue", (WC, -0.75, 1.7), (6.0, 2.4, 0.4), 22.0, (0.42, 0.58, 1.0), (1.1, 1.1))
    sc.area("RoomDim", (3.6, 4.6, 3.4), (6.6, 1.4, 0.8), 40.0, (0.66, 0.74, 1.0), (2.5, 2.0))
    sc.area("EmberReach", (9.2, 3.2, 0.9), (7.2, 1.3, 1.0), 8.0, (1.0, 0.42, 0.14), (0.6, 0.6))
    sc.room_haze(0.008, (1.0, 0.92, 0.82), 0.4, 2.2, K.X1, 0.02, 6.5, K.H)
    sc.cam("wide", CAM, TARGET, tuple(lp + Vector((0, 0, 0.12))), 4.0)


sc.run("H3", "s_h3", EXPOSURE, build)
