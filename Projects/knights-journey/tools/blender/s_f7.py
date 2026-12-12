"""S-F7: The Gate Left Open. Set: village-edge. Light: moon. Lens: wide.
At knee height at the field gate, looking out along a muddy track pressed
with cart ruts and hoofprints that vanish toward dark woods: a five-bar
gate hanging wide open on rope hinges, a torn sack leaking grain, a
snapped staff in the verge, a hurdle fence running off, moonlit mist on
the treeline, one small warm window far off at the left."""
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
from sets import village_edge as VE

EXPOSURE = 2.3
GY = 4.4
CAM = (-1.35, 0.9, 0.70)
TARGET = (-0.6, 30.0, 1.6)


def five_bar(name, w=2.9, h=1.2):
    oak = C.M("oak", age="worn", scale=1.5)
    p = []
    for k in range(5):
        p.append(C.box_mesh("%s_bar%d" % (name, k), (w, 0.05, 0.09), (w / 2, 0, 0.2 + k * (h - 0.25) / 4), oak))
    for x in (0.06, w / 2, w - 0.06):
        p.append(C.box_mesh("%s_up%d" % (name, int(x * 100)), (0.09, 0.06, h), (x, 0.0, h / 2 + 0.05), oak))
    br = C.box_mesh(name + "_brace", (math.hypot(w, h - 0.3), 0.05, 0.09), (w / 2, 0.02, h / 2 + 0.05), oak)
    br.rotation_euler = (0, -math.atan2(h - 0.3, w), 0)
    p.append(br)
    for o in p:
        C.bevel(o, 0.008)
    return KP.group(name, p)


def lane():
    """The churned lane as one modelled surface: two deep cart ruts, a
    crown between them, hoof-trodden mud and water lying in the low spots."""
    nx, ny = 150, 900
    x = np.linspace(-3.6, 1.6, nx)
    y = 1.0 + 62.0 * np.linspace(0, 1, ny) ** 2.2
    X, Y = np.meshgrid(x, y)
    rng = np.random.default_rng(7)
    w = 0.12 * np.sin(Y * 0.23) + 0.05 * np.sin(Y * 0.9)
    Z = np.zeros_like(X)
    for s in (-1, 1):
        d = X + 1.2 - s * 0.68 - w
        Z += -0.13 * np.exp(-(d / 0.11) ** 2) + 0.055 * (np.exp(-((d - 0.2) / 0.08) ** 2) + np.exp(-((d + 0.2) / 0.08) ** 2))
    for f, a in ((3.1, 0.018), (7.7, 0.011), (17.0, 0.006)):
        p = rng.uniform(0, 6, 4)
        Z += a * (np.sin(X * f + p[0] + 1.3 * np.sin(Y * f * 0.7 + p[1])) + np.sin(Y * f * 0.8 + p[2] + np.sin(X * f + p[3])))
    for k in range(260):                      # hoof and foot pocks
        px, py = -1.2 + rng.normal(0, 0.55), 1.4 + 26 * rng.uniform(0, 1) ** 1.6
        r2 = ((X - px) / 0.065) ** 2 + ((Y - py) / 0.085) ** 2
        Z += -0.035 * np.exp(-r2 ** 2) + 0.014 * np.exp(-((np.sqrt(r2) - 1.5) / 0.35) ** 2)
    Z += 0.06 - 0.06 * np.clip((np.abs(X + 1.0) - 2.0) / 0.6, 0, 1)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3)
    F = np.array([(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)])
    sc.mesh_np("MudLane", V, F, C.M("packed_earth", scale=0.45, val=0.42))
    C.box_mesh("RutWater", (1.9, 40.0, 0.002), (-1.2, 22.0, -0.022), C.M("water", deep=(0.02, 0.025, 0.03), murk=0.6))


def build():
    V2.install()
    VE.build(dry=False, crop=False)
    for n in ("Lane", "Rut-1", "Rut1", "Cott"):
        sc.drop(n)
    f = bpy.data.objects["Field"]
    f.location.z = -0.12
    for s in (-1, 1):
        C.box_mesh("Bank%d" % s, (60.0, 140.0, 0.2), (-1.0 + s * 32.0, 68.0, -0.095), C.M("meadow"))
    lane()
    oak = C.M("oak", age="worn", scale=1.2)
    for x in (-3.2, 0.75):
        p = C.box_mesh("GatePost%d" % int(x * 10), (0.22, 0.22, 1.55), (x, GY, 0.75), oak)
        C.bevel(p, 0.02)
        KP.displace(p, 0.02, 0.3, salt=int(x * 10) + 50, levels=3)
    gt = five_bar("Gate")
    gt.location = (0.75, GY + 0.05, 0.06)
    gt.rotation_euler = (math.radians(1.5), 0, math.radians(62))
    for z in (0.35, 1.05):
        KP.wire("RopeHinge%d" % int(z * 100), [(0.75 + 0.14 * math.cos(a), GY + 0.14 * math.sin(a), z + 0.008 * a) for a in [k / 10 * 4 * math.pi for k in range(21)]],
                0.012, C.M("rope"))
    sk = KP.grain_sack("TornSack")
    sk.scale = (1.15, 1.15, 1.15)
    sk.rotation_euler = (math.radians(8), 0, math.radians(-60))
    sk.location = (-2.30, 3.75, 0.035)
    g_ = np.random.default_rng(1442)
    V2.grain("Grain", np.stack([-2.10 + g_.normal(0, 0.10, 2600), 3.62 + g_.normal(0, 0.07, 2600), 0.075 + np.abs(g_.normal(0, 0.012, 2600))], -1), size=0.0045, colour=(0.60, 0.42, 0.18))
    for k, (a, b) in enumerate((((0.55, 3.0, 0.10), (0.95, 3.75, 0.12)), ((0.80, 3.95, 0.13), (1.35, 4.35, 0.06)))):
        KP.wire("Staff%d" % k, [a, b], 0.019, C.M("oak", age="new"))
    # the hurdle line runs off to the left
    wat = C.M("bark", colour=(0.32, 0.27, 0.2))
    r = C.rng(1450)
    for k in range(9):
        ox, oy = -3.4 - k * 1.8, GY + 0.1 + 0.25 * k
        for j in range(7):
            x = ox - j * 0.3
            KP.wire("HUp%d_%d" % (k, j), [(x, oy, 0), (x, oy, 1.05 + r.uniform(-0.05, 0.08))], 0.016, wat)
        for m in range(13):
            KP.wire("HW%d_%d" % (k, m), [(ox + 0.05 - i * 0.15, oy + 0.022 * (-1) ** (i // 2 + m), 0.12 + m * 0.07 + r.uniform(-0.012, 0.012)) for i in range(14)], 0.012, wat)
    V2.woods(-60, 60, 44, 66, 90, (9, 15), 1455)
    V2.verge((-9, -3.5, 2.4, 12), 520, 1456)
    V2.verge((0.9, 7, 2.2, 14), 520, 1457)
    ct = V2.cottage("FarCott", (-13.5, 27.0), rz=0.35, lit=True)
    C.fire_light("FarGlow", (-12.6, 24.4, 1.3), 40.0, 0.1, (1.0, 0.5, 0.2)).visible_camera = False
    C.light("moon", sun_turn=262.0, photo=False, strength=3.0)
    C.sun_lamp(262.0, 30.0, energy=0.75, colour=(0.66, 0.78, 1.0), name="MoonKey")
    sc.cloudy_sky((0.026, 0.036, 0.062), (0.003, 0.006, 0.018), (0.040, 0.05, 0.075), cover=0.5, scale=2.2, seed=6.0, top=0.5)
    C.haze(0.0120, (0.62, 0.70, 0.88), 0.4, box=((-80, 26, 0.02), (80, 70, 2.6)))
    sc.cam("wide", CAM, TARGET, (-1.2, 5.0, 0.2), 8.0)


sc.run("F7", "s_f7", EXPOSURE, build)
