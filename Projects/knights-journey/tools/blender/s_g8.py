"""S-G8: Stools Pulled Together. Set: kitchen. Light: day. Lens: normal.
At table height at one end of the long scrubbed table: five mismatched
stools drawn close round it, wooden mugs, a clay jug and a basket of
carrots and apples left on the boards, floury handprints on a bread
board; daylight slants in from the shutters, the wide hearth glows
softly behind."""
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

EXPOSURE = 1.15
CAM = (1.85, 1.95, 1.62)
TARGET = (5.6, 3.58, 0.77)
TX0, TX1, TY, TH = 4.55, 7.35, 3.45, 0.76


def build():
    V2.install()
    K.build(fire=160.0, steam=False)
    st = V3.rock(tint=(1.0, 0.95, 0.87), val=1.1)
    sc.drop("WallN")
    V4.wall("NorthW", V3.plane_fn((0, K.Y1, 0), (1, 0, 0), (0, 1, 0)), 0.0, 10.4, 0, K.H, (), st, salt=161, depth=0.3, row=(0.18, 0.28), run=(0.28, 0.6))
    sc.drop("WallE")
    V4.wall("EastW", V3.plane_fn((K.X1, 0, 0), (0, 1, 0), (1, 0, 0)), 0.0, 7.0, 0, K.H, (), st, salt=163, depth=0.3, row=(0.18, 0.28), run=(0.28, 0.6))
    sc.drop("Floor")
    V4.paving("Pave", 1.5, 10.0, 0.0, 7.0, V3.rock(tint=(1.0, 0.95, 0.88), val=0.75, vary=0.25), salt=165)
    # the long table: scrubbed pale boards on trestles
    wd = C.M("oak", age="worn", scale=1.2)
    L = TX1 - TX0
    for k in range(4):
        b = C.box_mesh("Board%d" % k, (L + 0.02 * (k % 2), 0.212, 0.05), ((TX0 + TX1) / 2, TY - 0.33 + k * 0.22, TH - 0.025), wd)
        C.bevel(b, 0.006)
        KP.displace(b, 0.003, 0.12, salt=k, levels=4)
    for x in (TX0 + 0.45, TX1 - 0.45):
        for s in (-1, 1):
            KP.wire("Leg%d_%d" % (int(x * 10), s), [(x, TY + s * 0.18, TH - 0.06), (x, TY + s * 0.36, 0.0)], 0.036, wd)
        C.box_mesh("Trestle%d" % int(x * 10), (0.09, 0.80, 0.08), (x, TY, TH - 0.09), wd)
        C.box_mesh("TrTie%d" % int(x * 10), (0.05, 0.62, 0.07), (x, TY, 0.28), wd)
    C.box_mesh("Stretcher", (L - 0.9, 0.05, 0.08), ((TX0 + TX1) / 2, TY, 0.28), wd)
    # five stools, no two alike
    s1 = KD.stool3("Stool1", h=0.45, r=0.17, salt=1)
    s1.location = (4.22, 3.22, 0)
    s2 = KD.stool("Stool2", h=0.40, r=0.18, salt=2)
    s2.location = (4.26, 3.74, 0)
    s3 = KD.stool3("Stool3", h=0.52, r=0.15, salt=3)
    s3.location = (4.72, 2.78, 0)
    KM.place("wooden_stool_01", (4.80, 4.16, 0), rot_z=0.6, name="Stool4")
    s5 = KD.bench("Stool5", length=0.62, h=0.43, salt=5)
    s5.location = (5.45, 2.74, 0)
    s5.rotation_euler = (0, 0, math.radians(8))
    # on the table
    def on(o, x, y, z=0.0, rz=0.0):
        o.location = (x, y, TH + z)
        o.rotation_euler = (0, 0, math.radians(rz))
        return o
    for k, (x, y, rz) in enumerate(((4.78, 3.16, 200), (4.72, 3.62, 130), (5.02, 3.07, 260), (5.12, 3.78, 60), (6.25, 3.60, 300))):
        on(V4.mug("Mug%d" % k, R=0.038 + 0.004 * (k % 3), H=0.10 + 0.012 * (k % 2), salt=k), x, y, 0.002, rz)
    on(KD.clay_jug("Jug", h=0.27, salt=2), 5.45, 3.72, 0.0, 40)
    bx, by = 5.12, 3.42
    on(KD.basket("Basket", r=0.20, h=0.13, salt=4, handle=False), bx, by)
    r = C.rng(88)
    for k in range(13):
        a = r.uniform(-0.5, 0.5) + math.pi + (0.2 if k % 2 else -0.2)
        c = KD.carrot("Carrot%d" % k, L=r.uniform(0.15, 0.20), salt=k)
        c.location = (bx + 0.03 + r.uniform(-0.05, 0.06), by + r.uniform(-0.12, 0.10), TH + 0.115 + 0.012 * (k % 4))
        c.rotation_euler = (r.uniform(-0.15, 0.15), r.uniform(-0.25, 0.1), a)
    for k, (dx, dy, dz) in enumerate(((0.10, 0.08, 0.10), (0.13, -0.01, 0.10), (0.06, 0.13, 0.10), (0.10, 0.04, 0.165), (0.02, 0.10, 0.155))):
        KM.place("food_apple_01", (bx + dx, by + dy, TH + dz), rot_z=k * 1.3, name="Apple%d" % k, tilt=(0.2 * k, 0.1))
    KM.place("food_apple_01", (4.92, 3.33, TH + 0.002), rot_z=2.0, name="AppleOut")
    c = KD.carrot("CarrotOut", L=0.19, salt=40)
    c.location = (4.80, 3.40, TH + 0.015)
    c.rotation_euler = (0, 0, 0.7)
    # bread board with floury handprints
    bb = C.box_mesh("BreadBoard", (0.46, 0.32, 0.022), (0, 0, 0.011), C.M("oak", age="dark", scale=2.0))
    C.bevel(bb, 0.006)
    fl = C.M("linen", colour=(0.82, 0.80, 0.74))
    parts = [bb]
    for h, (hx, hy, rz) in enumerate(((-0.10, -0.01, 12), (0.10, 0.0, -14))):
        ca, sa = math.cos(math.radians(rz)), math.sin(math.radians(rz))
        for k, (px, py, rx, ry, ang) in enumerate(((0, -0.035, 0.036, 0.040, 0), (-0.030, 0.035, 0.0075, 0.030, 10), (-0.010, 0.045, 0.0078, 0.034, 3), (0.011, 0.043, 0.0078, 0.032, -4), (0.031, 0.030, 0.0068, 0.026, -12),
                                                     (0.052 if h == 0 else -0.052, -0.022, 0.0085, 0.028, -48 if h == 0 else 48))):
            q = C.lathe("Print%d_%d" % (h, k), [(0, 0.0012), (0.8, 0.0009), (1.0, 0)], 22, fl, True, jitter=0.14, salt=10 * h + k)
            q.scale = (rx, ry, 1)
            q.rotation_euler = (0, 0, math.radians(rz + ang))
            q.location = (hx + px * ca - py * sa, hy + px * sa + py * ca, 0.0222)
            parts.append(q)
    g = KP.group("BreadBoardG", parts)
    on(g, 4.83, 3.70, 0.001, -62)
    g.location.x, g.location.y = 5.72, 3.28
    # herbs on a hook from the beam
    hb = KP.dried_herb_bundle("Herbs")
    hb.rotation_euler = (math.radians(90), 0, 0)
    hb.scale = (1.5, 1.5, 1.5)
    hb.location = (7.6, 4.75, 1.72)
    KP.wire("HerbLine", [(7.6, 4.75, 3.9), (7.6, 4.75, 1.9)], 0.004, C.M("rope"))
    for n_ in ("HearthJamb-1", "HearthJamb1", "HearthLintel", "Hood"):
        o = bpy.data.objects[n_]
        o.data.materials.clear()
        o.data.materials.append(V3.rock(tint=(1.0, 0.95, 0.87), val=1.05, vary=0.0, scale=0.7))
    sc.drop("HearthBack")
    V4.wall("HearthBk", V3.plane_fn((K.X1 - 0.12, 0, 0), (0, 1, 0), (1, 0, 0)), 2.05, 5.15, 0, 2.3, (), V3.rock(val=0.35), salt=167, depth=0.1, row=(0.16, 0.24), run=(0.24, 0.5))
    for k, (y, R) in enumerate(((2.5, 0.15), (3.05, 0.12), (4.25, 0.14))):      # copper pans before the hearth
        p = C.lathe("Pan%d" % k, [(0, 0), (R * 0.85, 0.0), (R, R * 0.2), (R, R * 0.9), (R * 1.05, R * 0.95), (R * 0.96, R * 0.95), (R * 0.94, R * 0.2), (0, R * 0.06)], 40, C.M("bronze", tarnish=0.15), True)
        p.location = (8.3, y, 1.50)
        KP.wire("PanBail%d" % k, [(8.3, y + R * math.cos(a), 1.50 + R * 0.9 + R * 0.9 * math.sin(a)) for a in np.linspace(0, math.pi, 14)], 0.005, C.M("iron"))
        KP.wire("PanLine%d" % k, [(8.3, y, 1.50 + R * 1.8), (8.3, y, 3.9)], 0.004, C.M("iron"))
    for k, x in enumerate((7.9, 8.2, 8.5)):
        ld = KD.wooden_spoon("Ladle%d" % k, L=0.42)
        ld.location = (8.3, x - 4.5, 1.86)
        ld.rotation_euler = (0, math.radians(90), 0.4 * k)
        KP.wire("LadleLine%d" % k, [(8.3, x - 4.5, 3.9), (8.3, x - 4.5, 1.88)], 0.003, C.M("rope"))
    C.box_mesh("Outside", (60, 60, 0.1), (5, -31, -0.05), C.M("packed_earth"))
    C.light("day", sun_turn=196.0, photo=False, elev=38.0)
    C.sun_lamp(196.0, 38.0, energy=5.0, colour=(1.0, 0.93, 0.80), angle=0.6, name="DaySun")
    for k, x in enumerate((3.2, 6.6)):
        sc.area("WinSky%d" % k, (x, -0.3, 2.2), (x - 0.4, 4.0, 0.6), 150.0, (0.86, 0.93, 1.0), (1.1, 1.4))
    sc.area("RoomSoft", (3.0, 2.0, 3.8), (5.2, 3.5, 0.5), 45.0, (1.0, 0.96, 0.90), (2.5, 2.5))
    C.haze(0.012, (1.0, 0.96, 0.88), 0.5, box=((3.4, 0.05, 0.05), (9.0, 6.95, 4.1)))
    sc.cam("normal", CAM, TARGET, (4.95, 3.35, 0.82), 5.0)


sc.run("G8", "s_g8", EXPOSURE, build)
