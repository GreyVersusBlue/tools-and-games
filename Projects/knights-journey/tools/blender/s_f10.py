"""S-F10: Two Banners in One Wind. Set: courtyard. Light: day. Lens: long.
From the courtyard floor looking up and across at the gatehouse with an
85 mm lens: two plain pennants, one deep blue and one rust red, streaming
the same way from poles on the battlement against bright clean sky; warm
sunlit stone, the portcullis raised, arrow slits, a stone trough, empty
cobbles with straw tracks, a few doves in flight."""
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
from sets import courtyard as CY
from sets import new_b4 as N

EXPOSURE = -1.7
CAM = (7.0, 77.0, 1.7)
TARGET = (-0.4, -1.0, 8.3)


def portcullis():
    iron = C.M("iron", kind="forged")
    oak = C.M("oak", age="dark")
    w = CY.GATE_W - 0.1
    z0 = 3.35
    for k in range(8):
        x = -w / 2 + 0.1 + k * (w - 0.2) / 7
        C.box_mesh("PortV%d" % k, (0.12, 0.10, 2.2), (x, -0.75, z0 + 1.1), oak)
        sp = C.mesh_object("PortSpike%d" % k, [(x - 0.07, -0.81, z0), (x + 0.07, -0.81, z0), (x + 0.07, -0.69, z0), (x - 0.07, -0.69, z0), (x, -0.75, z0 - 0.26)],
                           [(0, 1, 2, 3), (0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0)], iron)
    for j in range(4):
        C.box_mesh("PortH%d" % j, (w, 0.13, 0.10), (0, -0.75, z0 + 0.14 + j * 0.5), iron)


def dove(name, loc, rz, flap):
    """A dove in flight, small and plain: body, tail, two raised wings."""
    m = C.M("linen", colour=(0.88, 0.88, 0.86))
    b = C.lathe(name + "_b", [(0, -0.16), (0.03, -0.12), (0.052, -0.02), (0.045, 0.06), (0.028, 0.10), (0.03, 0.125), (0, 0.16)], 14, m, True)
    b.rotation_euler = (math.radians(90), 0, math.radians(90))
    p = [b, C.mesh_object(name + "_t", [(0.13, 0.02, 0), (0.13, -0.02, 0), (0.27, -0.06, 0.0), (0.27, 0.06, 0.0)], [(0, 1, 2, 3)], m)]
    for s in (-1, 1):
        zz = math.sin(flap)
        yy = math.cos(flap)
        p.append(C.mesh_object("%s_w%d" % (name, s), [(-0.06, s * 0.03, 0.02), (0.06, s * 0.03, 0.02), (0.10, s * 0.20 * yy, 0.20 * zz), (0.12, s * 0.36 * yy, 0.36 * zz),
                                                       (0.02, s * 0.24 * yy, 0.25 * zz), (-0.05, s * 0.14 * yy, 0.15 * zz)], [(0, 1, 2, 3, 4, 5)], m))
    g = KP.group(name, p)
    g.location, g.rotation_euler, g.scale = loc, (0, math.radians(-8), rz), (1.5,) * 3
    return g


def build():
    V2.install()
    CY.build()
    bpy.context.view_layer.update()
    # an 85 mm view of the whole gatehouse needs 70 m: clear the north side
    for o in list(bpy.data.objects):
        if o.type == "MESH" and min((o.matrix_world @ Vector(c)).y for c in o.bound_box) > 14.0:
            bpy.data.objects.remove(o, do_unlink=True)
    C.box_mesh("FarCourt", (80, 90, 0.2), (0, 60, -0.115), C.M("cobbles", scale=0.42))
    C.box_mesh("Outside", (200, 200, 0.2), (0, -108, -0.13), C.M("meadow"))
    V2.woods(-30, 30, -70, -34, 26, (8, 13), 1520)
    portcullis()
    for k, (x, col) in enumerate(((-4.4, (0.025, 0.07, 0.36)), (2.6, (0.42, 0.075, 0.03)))):
        N.pennant("Pen%d" % k, (x, -1.2), 4.2, col, wind=(1, 0.12, 0), L=3.6, W=1.25, salt=1510 + k, z0=CY.GH_H)
    for x in (-4.1, 4.1):
        for z in (5.2, 9.2):
            C.box_mesh("Slit%d_%d" % (int(x), int(z)), (0.16, 0.06, 1.1), (x, -0.005, z), C.M("dark"))
            for s in (-1, 1):
                C.box_mesh("SlitQ%d_%d_%d" % (int(x), int(z), s), (0.16, 0.10, 1.4), (x + s * 0.17, 0.02, z), C.M("ashlar", scale=0.6))
            C.box_mesh("SlitH%d_%d" % (int(x), int(z)), (0.5, 0.10, 0.16), (x, 0.02, z + 0.64), C.M("ashlar", scale=0.6))
    cd = sc.rough_boards("PlankDoor", 1.05, 2.05, 0.06, salt=1514, straps=3)
    C.box_mesh("DoorShade", (1.15, 0.05, 2.15), (4.05, 0.005, 1.07), C.M("dark"))
    cd.rotation_euler = (0, 0, math.pi)
    cd.location = (4.58, 0.06, 0.02)
    st = C.M("limestone", scale=0.3, val=0.8)
    for (sx, sy, sz, x, y, z) in ((2.2, 0.8, 0.14, 0, 0, 0.07), (2.2, 0.14, 0.62, 0, -0.33, 0.31), (2.2, 0.14, 0.62, 0, 0.33, 0.31), (0.14, 0.8, 0.62, -1.03, 0, 0.31), (0.14, 0.8, 0.62, 1.03, 0, 0.31)):
        t = C.box_mesh("Trough%d" % int(1000 * (x + y + z)), (sx, sy, sz), (x - 4.6, y + 1.4, z), st)
        C.bevel(t, 0.02)
    C.box_mesh("TroughWater", (1.95, 0.56, 0.02), (-4.6, 1.4, 0.5), C.M("water"))
    KD.hay_scatter("StrawTracks", (0.6, 12.0, 0), 5.0, 5000, salt=1512, floor=0.0, stretch=(0.35, 2.4), thick=0.004)
    for k, (x, z, f) in enumerate(((-1.6, 11.6, 0.9), (-0.5, 12.5, 0.2), (0.5, 11.2, 0.6), (1.1, 13.6, -0.2), (-2.5, 13.2, 0.7))):
        dove("Dove%d" % k, (x, 4.0 + k, z), 0.4 + 0.5 * k, f)
    C.light("day", sun_turn=38.0, photo=False, elev=42.0)
    sc.cloudy_sky((1.30, 1.75, 2.30), (0.42, 0.85, 1.75), (2.6, 2.7, 2.8), cover=0.38, scale=3.0, seed=2.2, top=0.4)
    sc.cam("long", CAM, TARGET, (0.0, 0.0, 8.0), 8.0)


sc.run("F10", "s_f10", EXPOSURE, build)
