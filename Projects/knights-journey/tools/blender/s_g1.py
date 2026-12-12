"""S-G1: The Apple Core. Set: courtyard. Light: night-torch. Lens: wide."""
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
import kit_b6 as B6
import kit_models as KM
import numpy as np
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import courtyard as CY
from sets import forest_edge as FE
from sets import training_yard as TY


EXPOSURE = 1.1
CORE = Vector((-4.29, 5.665, 0.0))
CAM = (-4.17, 5.10, 0.29)
TARGET = (-5.9, 19.0, -0.95)
RING = (-5.2, 9.0, 2.1)


def build():
    V2.install()
    P = CY.build()
    P["ground"].location.z -= 0.02
    B6.fitted_cobbles("Near", -11.0, 2.5, 5.0, 13.0, salt=1901)
    sc.drop("Stable_in")
    sc.drop("StableDoorL2")
    # the stable: one far lamp deep inside, the horse a dark shape before it
    C.box_mesh("StableBackW", (9.0, 0.2, 3.5), (-8.0, 25.0, 1.75), C.M("planks", kind="old", scale=0.5))
    C.fire_light("StableLamp", (-7.0, 23.8, 1.7), 420.0, 0.1, (1.0, 0.56, 0.24)).visible_camera = False
    hs = KF.horse("DarkHorse", coat="black", height=1.5, head_down=0.1)
    hs.location = (-7.35, 21.0, 0)
    hs.rotation_euler = (0, 0, math.radians(228))
    for k, (x, z) in enumerate(((-10.0, 2.1), (-5.9, 2.1), (-0.6, 2.2), (8.0, 2.2), (10.3, 2.2))):
        t = KD.wall_torch("Torch%d" % k, salt=1902 + k, glow=0.75)
        t.location = (x, 18.68 if x < -3 else (19.0 if x < 6 else 17.98), z)
        t.scale = (1.3,) * 3
    # the core
    co = B5.apple_core("Core", salt=1)
    co.scale = (1.2,) * 3
    co.rotation_euler = (math.radians(12), math.radians(72), math.radians(24))
    co.location = CORE
    sc.sit_on(co, 0.023)
    r = np.random.default_rng(1905)
    cx, cy, R = RING
    # the ring: straw pressed flat where they sat, thinner inside
    P_ = []
    for _ in range(9000):
        a = r.uniform(0, 6.283)
        rr = R + r.normal(0, 0.26) + 0.18 * math.sin(a * 10)
        x, y = cx + rr * math.cos(a), cy + rr * math.sin(a)
        t, L = r.uniform(0, 6.283), r.uniform(0.05, 0.16)
        d = np.array([math.cos(t), math.sin(t)]) * L
        z = r.uniform(0.012, 0.030)
        P_.append([(x - d[0], y - d[1], z), (x, y, z + 0.006), (x + d[0], y + d[1], z - 0.002)])
    KD.strands("RingStraw", P_, 0.0016, C.M("straw"))
    # broken straw trodden into the mud of the joints, and a little lying flat on top
    n = 60000
    x, y = r.uniform(-9.0, 0.5, n), 5.1 + 7.5 * r.uniform(0, 1, n) ** 1.6
    t, L = r.uniform(0, 6.283, n), r.uniform(0.012, 0.045, n)
    z = np.where(np.arange(n) < n * 0.95, r.uniform(0.011, 0.019, n), r.uniform(0.027, 0.031, n))
    d = np.stack([np.cos(t), np.sin(t)], -1) * L[:, None]
    tip = z + r.normal(0.0, 0.004, n)
    S3 = np.stack([np.stack([x - d[:, 0], y - d[:, 1], z], -1), np.stack([x, y, z + 0.001], -1), np.stack([x + d[:, 0], y + d[:, 1], np.maximum(tip, 0.010)], -1)], 1)
    B6.strands_np("Trodden", S3, 0.0012, 0.0010, C.M("straw"))
    rc = KD.rope_coil("Rope", r_out=0.20, turns=5, thick=0.016, salt=1907)
    rc.location = (-3.55, 7.1, 0.02)
    for k, (x, y, a) in enumerate(((-5.45, 6.75, 0.5), (-5.15, 6.95, 0.15))):
        p = [(x + 0.62 * t * math.cos(a), y + 0.62 * t * math.sin(a) + 0.02 * math.sin(3 * t), 0.030) for t in np.linspace(0, 1, 9)]
        KP.wire("Crop%d" % k, p, 0.0085, C.M("tack"), taper=[1.35, 1.35, 1.2, 1.0, 0.85, 0.75, 0.65, 0.5, 0.4])
        KP.strip("CropTip%d" % k, [p[-1], (p[-1][0] + 0.05 * math.cos(a), p[-1][1] + 0.05 * math.sin(a), 0.028)], 0.020, 0.002, C.M("worn_leather"), up=(0, 0, 1))
    n = 260
    pt = np.stack([r.uniform(-8.0, -1.5, n), 5.6 + 6.5 * r.uniform(0, 1, n), np.full(n, 0.026)], -1)
    B5.flakes("PetalsA", pt[: n // 2], 0.012, (0.70, 0.20, 0.22), 1)
    B5.flakes("PetalsB", pt[n // 2:], 0.012, (0.80, 0.66, 0.30), 2)
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.cloudy_sky((0.040, 0.050, 0.10), (0.012, 0.018, 0.050), (0.045, 0.05, 0.085), cover=0.5, scale=3.0, top=0.5)
    sc.spot("TorchNear", (-1.6, 4.4, 3.2), tuple(CORE + Vector((-0.4, 0.8, 0))), 330.0, (1.0, 0.56, 0.24), angle=60.0, blend=0.7, soft=0.06)
    sc.area("NightFill", (-5.0, 6.0, 9.0), (-5.0, 12.0, 0.0), 90.0, (0.45, 0.58, 1.0), (9.0, 9.0))
    sc.cam("wide", CAM, TARGET, CORE + Vector((0, 0, 0.03)), 5.6)


sc.run("G1", "s_g1", EXPOSURE, build)
