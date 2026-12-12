"""S-H4: The Banner in the Way. Set: courtyard. Light: late. Lens: wide."""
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


EXPOSURE = 0.0
CAM = (0.6, 6.4, 1.6)
TARGET = (1.4, 19.0, 1.75)
WIN = Vector((3.9, 18.98, 2.35))


def loaded(name, loc, rz, kind, salt, scale=0.72):
    w = KD.wagon(name, salt=salt, cover=False)
    w.location, w.rotation_euler, w.scale = loc, (0, 0, rz), (scale,) * 3
    r = C.rng(salt)
    M = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Scale(scale, 4)
    if kind == "sheaves":
        k = 0
        for lay, n in ((0, 7), (1, 6), (2, 4)):
            for i in range(n):
                for s in (-1, 1):
                    p = M @ Vector((-1.35 + (i + 0.5 * lay) * 0.42, s * 0.06, 1.16 + lay * 0.27))
                    g = B5.sheaf("%s_s%d" % (name, k), p, 0, 0, 0.82, k)
                    g.rotation_euler = (math.radians(90 + r.uniform(-8, 8)), 0, rz + (0 if s > 0 else math.pi) + r.uniform(-0.15, 0.15))
                    k += 1
    else:
        for k in range(230):
            x, y = r.uniform(-1.5, 1.5), r.uniform(-0.62, 0.62)
            z = 1.02 + 0.42 * (1 - (x / 1.7) ** 2) * (1 - (y / 0.75) ** 2) * r.uniform(0.75, 1.0)
            p = M @ Vector((x, y, z))
            if kind == "turnips":
                o = _shared("Turnip", k % 5, lambda i: KD.turnip("TurnipSrc%d" % i, R=0.055, salt=i))
            else:
                o = KM.place("food_apple_01", (0, 0, 0), 0, 1.1)
            o.location, o.rotation_euler = p, (r.uniform(0, 6), r.uniform(0, 6), r.uniform(0, 6))
    return w


_SRC = {}


def _shared(tag, i, make):
    if (tag, i) not in _SRC:
        g = make(i)
        c = bpy.data.collections.new("%s_c%d" % (tag, i))
        for o in [g] + list(g.children_recursive):
            for u in list(o.users_collection):
                u.objects.unlink(o)
            c.objects.link(o)
        _SRC[(tag, i)] = c
    e = bpy.data.objects.new("%s_i" % tag, None)
    e.instance_type, e.instance_collection = "COLLECTION", _SRC[(tag, i)]
    C.link(e)
    return e


def build():
    V2.install()
    CY.build()
    # the kitchen window, and the plain gold cloth hung across it
    C.box_mesh("WinGlow", (1.10, 0.02, 1.25), tuple(WIN + Vector((0, -0.005, 0))), sc.glow_mat((1.0, 0.52, 0.16), 5.0))
    st = C.M("ashlar", scale=0.6)
    for s in (-1, 1):
        C.box_mesh("WinJamb%d" % s, (0.18, 0.12, 1.6), tuple(WIN + Vector((s * 0.64, -0.04, 0))), st)
    C.box_mesh("WinSill", (1.6, 0.18, 0.14), tuple(WIN + Vector((0, -0.06, -0.70))), st)
    C.box_mesh("WinHead", (1.5, 0.12, 0.18), tuple(WIN + Vector((0, -0.04, 0.72))), st)

    def fn(x, y):
        t = 0.5 - y / 1.5
        return (x * (1 - 0.03 * t) + 0.02 * math.sin(6 * t), -0.04 * t - (0.022 + 0.035 * t) * math.sin(x * 17 + 1.4 * t), -1.5 * t - 0.03 * (1 - (x / 0.55) ** 2) * (1 - t))
    bn = KP.sheet("GoldCloth", 1.06, 1.5, 90, 60, C.M("ribbon", colour=(0.55, 0.33, 0.05)), fn, thick=0.004)
    bn.location = tuple(WIN + Vector((0.0, -0.20, 0.78)))
    bn.scale = (1.12, 1, 1)
    KP.wire("BannerPole", [tuple(WIN + Vector((-0.72, -0.20, 0.79))), tuple(WIN + Vector((0.72, -0.20, 0.79)))], 0.022, C.M("oak", age="worn"))
    C.fire_light("LeakL", tuple(WIN + Vector((0, -0.10, 0))), 14.0, 0.1, (1.0, 0.52, 0.18)).visible_camera = False
    # crowded yard
    loaded("CartA", (-3.4, 11.6, 0), math.radians(28), "sheaves", 1921)
    loaded("CartB", (6.9, 12.2, 0), math.radians(112), "turnips", 1922)
    loaded("CartC", (-6.8, 15.6, 0), math.radians(-12), "apples", 1923)
    loaded("Crooked", (1.6, 13.4, 0), math.radians(-24), "sheaves", 1924, 0.80)
    N.well("YardWell", (8.6, 14.6))
    r = C.rng(1925)
    for k in range(26):
        x, y = ((-2.4 + r.uniform(0, 1.4), 10.6 + r.uniform(0, 1.2)) if k < 13 else (8.3 + r.uniform(0, 1.8), 9.6 + r.uniform(0, 1.6)))
        B5.sheaf("Stack%d" % k, (x, y, 0.10 + 0.22 * (k % 3)), r.uniform(0, 6.28), math.radians(86), 0.95, k)
    for k in range(5):
        B5.sheaf("Up%d" % k, (-2.6 + 0.33 * k, 12.0 + 0.1 * (k % 2), 0), k, math.radians(6), 1.05, k)
    for k, (x, y, z, a) in enumerate(((4.1, 11.0, 0.24, 0.3), (4.95, 11.2, 0.24, 0.2), (4.5, 11.1, 0.68, 0.5))):
        hay_block("Bale%d" % k, (x, y, z), a, 1930 + k)
    # wheat garlands along the kitchen eaves
    for k in range(5):
        x0 = -2.2 + k * 1.7
        KP.wire("WheatGar%d" % k, [(x0 + 1.7 * i / 12, 18.55, 4.35 - 0.38 * math.sin(math.pi * i / 12)) for i in range(13)], 0.045, C.M("straw"))
        for j in range(6):
            t = (j + 0.5) / 6
            g = B5.sheaf("GarS%d_%d" % (k, j), (x0 + 1.7 * t, 18.5, 4.42 - 0.38 * math.sin(math.pi * t)), 0, 0, 0.36, j)
            g.rotation_euler = (math.radians(180 + r.uniform(-15, 15)), math.radians(r.uniform(-25, 25)), 0)
    KD.hay_scatter("YardStraw", (1.0, 10.5, 0), 7.0, 9000, salt=1926, floor=0.0, stretch=(1.3, 0.8), thick=0.003)
    C.light("late", sun_turn=292.0, photo=False, elev=20.0)
    C.sun_lamp(292.0, 33.0, energy=4.2, colour=(1.0, 0.64, 0.32), name="GoldSun")
    sc.cloudy_sky((0.95, 0.70, 0.45), (0.30, 0.42, 0.66), (1.0, 0.82, 0.62), cover=0.45, scale=2.6, seed=4.0, top=0.5)
    sc.cam("wide", CAM, TARGET, WIN, 5.6)


def hay_block(name, loc, rz, salt):
    """A trussed block of hay: rounded core under a coat of loose stems."""
    b = C.box_mesh(name, (0.85, 0.5, 0.44), (0, 0, 0), C.M("straw", colour=(0.42, 0.32, 0.13)))
    C.bevel(b, 0.06, 3)
    KP.displace(b, 0.05, 0.12, salt=salt, levels=4)
    r = np.random.default_rng(salt)
    p = []
    for _ in range(5200):
        f, u, v = r.integers(0, 3), r.uniform(-1, 1), r.uniform(-1, 1)
        s = r.choice((-1, 1))
        h = np.array([0.425, 0.25, 0.22])
        q = np.array([u, v, 0.0])
        q = np.roll(np.array([s * 1.0, u, v]), f) * h
        d = r.normal(0, 1, 3)
        d[f] *= 0.35
        d = d / np.linalg.norm(d) * r.uniform(0.04, 0.10)
        p.append([tuple(q - d), tuple(q * 1.03), tuple(q + d)])
    h = KD.strands(name + "_h", p, 0.0016, C.M("straw"))
    ties = [KP.wire("%s_t%d" % (name, s), [(s * 0.22, 0.26 * a, 0.23 * c) for a, c in ((-1, -1), (-1, 1), (1, 1), (1, -1))], 0.008, C.M("rope"), cyclic=True, smooth=False) for s in (-1, 1)]
    g = KP.group(name + "G", [b, h] + ties)
    g.location, g.rotation_euler = loc, (0, 0, rz)
    return g


sc.run("H4", "s_h4", EXPOSURE, build)
