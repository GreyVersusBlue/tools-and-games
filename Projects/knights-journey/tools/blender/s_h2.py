"""S-H2: The Tangled Bag. Set: forest-edge. Light: dawn. Lens: table."""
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
from sets import village_edge as VE



EXPOSURE = 2.1
RT = Vector((0.0, 1.9, 0.0))
CAM = (-0.28, -0.30, 0.46)
TARGET = (0.10, 5.0, 0.16)


def path(y):
    return 0.05 + 0.35 * np.sin(y * 0.22)


def arch(t):
    """Centre line of the root, t 0..1, across the path."""
    x = -1.35 + 2.7 * t
    return Vector((x, RT.y + 0.14 * math.sin(t * 5), -0.10 + 0.40 * math.sin(math.pi * t) ** 0.8 + 0.02 * math.sin(t * 17)))


def build():
    V2.install()
    FE.floor(path, mud=1.0)
    bark = C._tex_mat("root_bark", "bark_brown_02", 2.2, (0.80, 0.74, 0.66), 0.7, 0.6, 1.4)
    n = 60
    rt = KP.wire("ArchRoot", [tuple(arch(i / n)) for i in range(n + 1)], 0.070, bark, taper=[1.5 - 0.85 * i / n + 0.10 * math.sin(i * 0.9) for i in range(n + 1)])
    KP.displace(rt, 0.030, 0.07, salt=1990, levels=0)
    for k, (t, d) in enumerate(((0.12, (-0.5, -0.5)), (0.2, (-0.3, 0.7)), (0.86, (0.5, -0.6)), (0.80, (0.4, 0.8)))):
        p = arch(t)
        pts = [tuple(p + Vector((d[0] * s, d[1] * s, -0.30 * s + 0.05 * math.sin(s * 5)))) for s in np.linspace(0, 1, 12)]
        KP.displace(KP.wire("SideRoot%d" % k, pts, 0.040, bark, taper=[1.2 - 0.07 * i for i in range(12)]), 0.02, 0.06, salt=1991 + k, levels=0)
    FE.oak("Oak", (-2.55, 3.1, 0.0), R=0.62, salt=33)
    # the bag caught on the root, flap thrown back
    bg = KP.worn_travel_bag("Bag", strap="slack")
    bg.scale = (1.2,) * 3
    bg.location = (0.33, RT.y - 0.25, 0.02)
    bg.rotation_euler = (math.radians(-16), math.radians(9), math.radians(-14))
    sc.sit_on(bg, 0.0)
    lea = C.M("worn_leather")
    KP.strip("Snag", KP.catmull([Vector(p) for p in ((0.17, RT.y - 0.24, 0.20), (0.15, RT.y - 0.10, 0.33), (0.14, RT.y + 0.03, 0.385), (0.16, RT.y + 0.14, 0.30), (0.20, RT.y + 0.13, 0.17))], 8), 0.028, 0.004, lea, up=(1, 0, 0))
    # the signal cord: wound round and round the root, then a fat knot
    pts = []
    for i in range(150):
        u = i / 149
        t = 0.27 + 0.24 * u + 0.015 * math.sin(i * 0.21)
        a = u * 2 * math.pi * 6.5
        c = arch(t)
        R = 0.079 + 0.007 * math.sin(i * 0.5)
        pts.append(c + Vector((0.012 * math.sin(a * 0.5), R * math.cos(a), R * math.sin(a))))
    KP.rope("CordWrap", [tuple(p) for p in pts], 0.0065, strands=3)
    kc = arch(0.435) + Vector((0, -0.085, 0.045))
    kn = [(0.036 * (math.sin(t) + 1.6 * math.sin(2 * t)) / 2, 0.016 * -math.sin(3 * t) - 0.008, 0.036 * (math.cos(t) - 1.6 * math.cos(2 * t)) / 2) for t in np.linspace(0, 6.283, 60)]
    KP.rope("CordKnot", [tuple(kc + Vector(p)) for p in kn], 0.0075, strands=3)
    KP.rope("CordTail", [tuple(p) for p in KP.catmull([kc, kc + Vector((0.05, -0.05, -0.08)), kc + Vector((0.11, -0.10, -0.20)), Vector((0.62, RT.y - 0.32, 0.02)), Vector((0.80, RT.y - 0.50, 0.015)), Vector((0.66, RT.y - 0.64, 0.012))], 8)], 0.0065, strands=3, fray_end="end")
    ln = B5.unlit(KP.signal_lantern("Lantern"))
    ln.rotation_euler = (math.radians(90), 0, math.radians(-35))
    ln.location = (-0.47, RT.y - 0.20, 0.10)
    sc.sit_on(ln, -0.02)
    B5.boot_prints("Boots", [(0.05, 1.10), (0.05, 1.5), (0.10, 2.3), (0.3, 6.0)], mat=C.M("mud", scale=0.5), stride=0.34, salt=5, z=-0.030)
    off = lambda x, y: abs(x - path(y)) < 0.5
    FE.leaves((-1.8, 1.9, 0.5, 4.0), 3200, path, 1995, size=0.030, bare=0.8)
    FE.litter((-5.0, 5.0, 2.9, 14.0), 240, path, 1996)
    FE.wood(50, x=(-24, 24), y=(7, 42), path=path, salt=1997, clear=2.6)
    VE.windmill((0.0, 0.0))
    g = KP.group("RuinMill", [o for o in bpy.data.objects if o.parent is None and o.name.startswith(("Mill", "Stock", "Bar", "Edge")) and not o.name.startswith(("Stock2", "Bar2", "Edge2", "Bark", "Bare"))])
    g.location, g.scale = (4.5, 62.0, 0.0), (1.15,) * 3
    C.light("overcast", sun_turn=20.0, photo=False, strength=0.5)
    sc.cloudy_sky((0.62, 0.68, 0.76), (0.34, 0.42, 0.54), (0.68, 0.72, 0.78), cover=0.6, scale=1.8, seed=9.0, top=0.4)
    sc.area("DawnKey", (2.2, 3.8, 2.3), (0.1, RT.y, 0.2), 60.0, (0.80, 0.88, 1.0), (1.4, 1.0))
    sc.area("DawnFill", (-1.8, -0.6, 2.2), (0.1, RT.y, 0.1), 22.0, (0.70, 0.80, 1.0), (1.6, 1.2))
    C.haze(0.030, (0.78, 0.85, 0.96), 0.3, box=((-50, 4.5, -0.5), (50, 58, 5.0)))
    sc.cam("table", CAM, TARGET, (0.1, RT.y - 0.12, 0.28), 4.0)


sc.run("H2", "s_h2", EXPOSURE, build)
