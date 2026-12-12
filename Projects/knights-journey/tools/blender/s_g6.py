"""S-G6: The Hook by the Door. Set: armory. Light: night-torch. Lens: table.
A forged iron rail of three hooks on an oak post by a plank door: a sword
in a scuffed scabbard hung by its belt, a mail coif, a big iron ring of
small tools. A wool cloak over a rail beyond, a boot jack on its nail; a wall
torch at the left lights it all from one side over sooty stone."""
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

EXPOSURE = 0.6
CAM = (-0.12, -2.95, 1.50)
TARGET = (-0.24, 0.0, 1.40)
HZ = 1.66                               # the hooks


def coif(loc, turn):
    """Hung by the crown, limp, the face opening turned well to one side."""
    A0 = math.radians(turn)

    def place(u, v):
        a = u + 0.0
        r = np.interp(v, [0, 0.02, 0.07, 0.13, 0.24, 0.30, 0.42], [0.006, 0.035, 0.072, 0.088, 0.078, 0.092, 0.150])
        f = 1 + np.clip((v - 0.12) / 0.2, 0, 1) * (0.13 * np.sin(5 * a + 0.8) + 0.06 * np.sin(9 * a + 2.0))
        return np.stack([r * f * np.cos(a) * 1.05, r * f * np.sin(a) * 0.62, -v - 0.012 * np.sin(3 * a + 1) * np.clip(v / 0.3, 0, 1)], -1)

    def inside(u, v):
        d = (u - A0 + np.pi) % (2 * np.pi) - np.pi
        return ((d / 0.62) ** 2 + ((v - 0.175) / 0.085) ** 2 > 1) & (v < 0.40 + 0.015 * np.sin(4 * u))
    # circumference changes down the coif, so lay it in bands with rings to suit
    P = []
    for k, (v0, v1) in enumerate(((0.004, 0.02), (0.02, 0.05), (0.05, 0.09), (0.09, 0.28), (0.28, 0.35), (0.35, 0.42))):
        rm = float(np.interp((v0 + v1) / 2, [0, 0.02, 0.07, 0.13, 0.24, 0.30, 0.42], [0.006, 0.035, 0.072, 0.088, 0.078, 0.092, 0.150])) * 0.85
        P.append(V4.ring_mail("Coif%d" % k, lambda u, v, rm=rm: place(u / rm, v), lambda u, v, rm=rm: inside(u / rm, v), 0.0, 2 * math.pi * rm, v0, v1, ring=0.0050, salt=k))
    # dark lining
    nu, nv = 60, 60
    gu, gv = np.meshgrid(np.linspace(0, 2 * np.pi, nu), np.linspace(0.004, 0.41, nv))
    L = place(gu.ravel(), gv.ravel()) * np.array([0.93, 0.93, 1.0])
    keep = inside(gu, gv)[:-1, :-1]
    ix = np.arange(nu * nv).reshape(nv, nu)[:-1, :-1][keep]
    P.append(sc.mesh_np("CoifLining", L, np.stack([ix, ix + 1, ix + nu + 1, ix + nu], -1), C.M("wool", colour=(0.03, 0.022, 0.015), scale=3.0)))
    t = np.linspace(0, 2 * np.pi, 40)[:-1]
    e = place(A0 + 0.62 * np.cos(t), 0.175 + 0.085 * np.sin(t))
    P.append(KP.wire("CoifEdge", [tuple(x) for x in e], 0.0042, C.M("tack", tint=(0.32, 0.17, 0.08)), cyclic=True))
    g = KP.group("Coif", P)
    g.location = loc
    return g


def sword(loc):
    """In its scuffed scabbard, hung by the belt looped over the hook."""
    sca = C.M("worn_leather", tint=(0.20, 0.09, 0.04))
    belt = C.M("worn_leather", tint=(0.34, 0.17, 0.07))
    fe = C.M("iron", kind="forged")
    n = 14
    v, f = [], []
    for i, (z, w, t) in enumerate(((0, 0.030, 0.013), (-0.30, 0.028, 0.012), (-0.62, 0.023, 0.010), (-0.74, 0.015, 0.008), (-0.77, 0.004, 0.004))):
        v += [(w * math.cos(a), t * math.sin(a) * (1.0 if abs(math.sin(a)) < 0.9 else 1.15), z) for a in np.linspace(0, 2 * math.pi, n + 1)[:-1]]
    for i in range(4):
        f += [(i * n + k, (i + 1) * n + k, (i + 1) * n + (k + 1) % n, i * n + (k + 1) % n) for k in range(n)]
    P = [C.mesh_object("Scab", v, f, sca, True)]
    for z, h, w in ((-0.012, 0.030, 0.0325), (-0.70, 0.09, 0.0205)):      # locket and chape
        P.append(C.box_mesh("ScabFit%d" % int(-z * 100), (w * 2, 0.030 if z > -0.5 else 0.022, h), (0, 0, z), fe))
        C.bevel(P[-1], 0.006)
    g = C.box_mesh("SwGuard", (0.20, 0.022, 0.020), (0, 0, 0.018), fe)
    C.bevel(g, 0.005)
    gr = C.lathe("SwGrip", [(0, 0.028), (0.014, 0.028), (0.0165, 0.07), (0.013, 0.13), (0, 0.13)], 20, C.M("worn_leather", tint=(0.26, 0.12, 0.05)), True)
    KP.displace(gr, 0.0015, 0.012, salt=3, levels=2)
    P += [g, gr]
    for k in range(9):                                                      # wire binding, slipped where it is nicked
        z = 0.038 + k * 0.0098 + (0.004 if k in (4, 5) else 0)
        P.append(KP.wire("SwBind%d" % k, [(0.0162 * math.cos(a), 0.0162 * math.sin(a), z + 0.003 * math.sin(a)) for a in np.linspace(0, 6.283, 15)[:-1]], 0.0011, fe, cyclic=True))
    pm = C.lathe("SwPommel", [(0, -0.011), (0.020, -0.011), (0.027, 0), (0.020, 0.011), (0, 0.011)], 28, fe, True)
    pm.rotation_euler = (math.pi / 2, 0, 0)
    pm.location = (0, 0, 0.155)
    P.append(pm)
    for z in (-0.06, -0.17):                                                # belt lacing round the scabbard
        P.append(KP.strip("SwWrap%d" % int(-z * 100), [Vector((0.034 * math.cos(a), 0.018 * math.sin(a), z + 0.012 * math.cos(a))) for a in np.linspace(0, 6.283, 22)], 0.028, 0.003, belt, up=(0, 0, 1)))
    sw = KP.group("Sword", P)
    sw.location = loc + Vector((0.0, -0.045, -0.235))
    sw.rotation_euler = (0, math.radians(7), 0)
    b = [loc + Vector(q) for q in ((-0.012, -0.068, -0.30), (-0.052, -0.062, -0.16), (-0.026, -0.038, -0.01), (0.0, -0.032, 0.012), (0.026, -0.038, -0.01), (0.050, -0.062, -0.20), (0.030, -0.070, -0.41))]
    KP.strip("Belt", KP.catmull(b, 9), 0.030, 0.0035, belt, up=(0, 1, 0))
    tail = [loc + Vector(q) for q in ((0.030, -0.044, -0.01), (0.076, -0.066, -0.15), (0.088, -0.070, -0.36), (0.084, -0.064, -0.50))]
    KP.strip("BeltTail", KP.catmull(tail, 9), 0.030, 0.0035, belt, up=(0, 1, 0))
    bk = KP.buckle("BeltBuckle", w=0.042, h=0.046, r=0.0032, mat="brass")
    bk.location = loc + Vector((0.087, -0.073, -0.30))


def build():
    V2.install()
    T = Vector((-1.14, 0.0, 1.42))                        # the torch
    items = V3.lay(-2.2, 0.62, 0.0, 2.7, row=(0.15, 0.24), run=(0.22, 0.5), salt=111)
    fn = V3.plane_fn((0, 0, 0), (1, 0, 0), (0, 1, 0))
    soot = [i for i in items if abs(i[0][0] - T.x) < 0.14 + 0.16 * max(0, i[0][2] - 1.6) + i[1][0] * 0.6 and i[0][2] > T.z + 0.30]
    V3.blocks("Wall", [i for i in items if i not in soot], V3.rock(val=1.0), fn, salt=112)
    V3.blocks("WallSoot", soot, V3.rock(val=0.32, vary=0.6), fn, salt=113)
    C.box_mesh("Mortar", (4.0, 0.3, 2.8), (-1.35, 0.19, 1.4), C.M("mortar", colour=(0.20, 0.18, 0.15)))
    # the plank door at the right, in a heavy frame
    oak = C.M("oak", age="dark", scale=1.4)
    fr = C.box_mesh("Frame", (0.15, 0.20, 2.4), (0.69, 0.02, 1.2), oak)
    C.bevel(fr, 0.014)
    dr = KD.plank_door("Door", 1.0, 2.3, 0.06, kind="old", straps=3, studs=True, salt=1600)
    dr.location = (0.77, 0.06, 0)
    C.box_mesh("Floor", (6, 4, 0.1), (0, -1.5, -0.05), C.M("flagstone", scale=0.5, val=0.6))
    C.box_mesh("Ceil", (6, 5, 0.1), (0, -1.5, 2.75), C.M("planks", kind="old", scale=0.5, val=0.5))
    # post and iron hook rail
    wn = C.M("oak", age="worn", scale=1.4)
    po = C.box_mesh("HookPost", (0.17, 0.10, 2.7), (0.0, -0.05, 1.35), wn)
    C.bevel(po, 0.012)
    KP.displace(po, 0.005, 0.1, salt=4, levels=4)
    cr = C.box_mesh("HookBoard", (0.92, 0.05, 0.13), (0.02, -0.118, HZ + 0.05), wn)
    C.bevel(cr, 0.010)
    KP.displace(cr, 0.004, 0.08, salt=5, levels=4)
    fe = C.M("iron", kind="forged")
    pl = C.box_mesh("HookPlate", (0.84, 0.008, 0.045), (0.02, -0.148, HZ + 0.05), fe)
    C.bevel(pl, 0.002)
    for k, x in enumerate((-0.30, 0.02, 0.34)):
        KP.wire("Hook%d" % k, [(x, -0.148, HZ + 0.052), (x, -0.185, HZ + 0.035), (x, -0.215, HZ), (x, -0.245, HZ + 0.004), (x, -0.262, HZ + 0.045)], 0.0095, fe, taper=[1.2, 1.1, 1.0, 0.9, 0.7])
        for s in (-1, 1):
            nl = C.lathe("Nail%d_%d" % (k, s), [(0, 0.006), (0.006, 0.004), (0.008, 0), (0, 0)], 12, fe, True)
            nl.rotation_euler = (math.pi / 2, 0, 0)
            nl.location = (x + s * 0.06, -0.152, HZ + 0.05)
    coif(Vector((-0.30, -0.222, HZ + 0.012)), -35.0)
    sword(Vector((0.02, -0.190, HZ)))
    tr = V4.tool_ring("ToolRing")
    tr.location = (0.34, -0.222, HZ + 0.014)
    # wool cloak folded over a wall rail between the torch and the hooks
    rx, rz, ry = -0.73, 1.60, -0.13
    KP.wire("CloakRail", [(rx - 0.28, ry, rz), (rx + 0.28, ry, rz)], 0.016, wn)
    for s_ in (-1, 1):
        KP.wire("RailArm%d" % s_, [(rx + s_ * 0.255, 0.03, rz - 0.07), (rx + s_ * 0.255, -0.06, rz - 0.06), (rx + s_ * 0.255, ry, rz - 0.022), (rx + s_ * 0.255, ry - 0.025, rz + 0.012)], 0.007, fe)

    def fall(x, y):                                      # over the rail: a short back fall, a long front one
        d = (y + 0.5) * 1.16 - 0.36
        hem = 1 + 0.10 * x
        t = min(1.0, abs(d) / 0.35)
        fo = t * (0.022 * math.sin(x * 23 + 0.7) + 0.011 * math.sin(x * 47 + d * 3))
        if abs(d) < 0.034:
            a_ = d / 0.022
            return (x * 0.43, -0.022 * math.sin(a_), 0.022 * math.cos(a_))
        e = abs(d) - 0.034
        return (x * (0.43 + 0.05 * t) + 0.006 * math.sin(d * 15), (-0.024 - 0.020 * t + fo) if d > 0 else 0.024, -e * hem)
    cl = KP.sheet("Cloak", 1.0, 1.0, 80, 110, C.M("wool", colour=(0.030, 0.012, 0.010), scale=4.0), fall, thick=0.007)
    cl.location = (rx, ry, rz)
    # boot jack hung on a nail, low on the wall
    out = [(-0.055, 0.0), (0.055, 0.0), (0.060, -0.26), (0.050, -0.36), (0.030, -0.36), (0.018, -0.29), (0.0, -0.27), (-0.018, -0.29), (-0.030, -0.36), (-0.050, -0.36), (-0.060, -0.26)]
    n = len(out)
    bj = C.mesh_object("BootJack", [(x, y, z) for y in (-0.028, 0.0) for x, z in out], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], wn)
    C.bevel(bj, 0.004)
    bj.location = (0.36, -0.03, 1.18)
    KP.wire("JackLoop", [(0.36, -0.045, 1.16), (0.355, -0.05, 1.21), (0.365, -0.05, 1.21), (0.36, -0.045, 1.16)], 0.003, C.M("rope"))
    tc = KD.wall_torch("Torch", lit=True, glow=0.35, salt=1603)
    tc.location = T + Vector((0, -0.02, 0))
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.area("DimFill", (1.4, -2.6, 2.2), (0.1, 0, 1.3), 14.0, (0.75, 0.78, 1.0), (1.4, 1.0))
    sc.area("TorchReach", (-1.1, -1.15, 1.95), (0.05, -0.1, 1.35), 26.0, (1.0, 0.56, 0.26), (0.25, 0.25))
    sc.cam("table", CAM, TARGET, (0.02, -0.22, 1.4), 4.5)


sc.run("G6", "s_g6", EXPOSURE, build)
