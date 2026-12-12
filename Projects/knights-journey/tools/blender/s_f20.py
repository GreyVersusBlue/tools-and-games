"""S-F20: The Stair to the North Tower. Set: messenger-ways. Light: rain. Lens: wide.
Second rework pass, with the stair rebuilt. From the landing at the foot
of a newel stair: worn wet steps climb to the right and curve up round
the newel to a plank door standing ajar with lamplight behind it; grey
rain light from an arrow slit; an iron hand rope on the wall; a hooded
wool cloak dripping on a wooden peg, a pool under it; an unlit oil lamp
in a niche."""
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

EXPOSURE = 2.0
R, NR = 1.62, 0.15                     # well and newel radius
A0, DA, N_, RISE = math.radians(-48), math.radians(17.5), 8, 0.19
CAM = (0.0, -3.15, 1.45)
TARGET = (0.24, 1.2, 1.16)


def at(a, r, z):
    return Vector((r * math.cos(a), r * math.sin(a), z))


def build():
    V2.install()
    wet = V3.rock(tint=(0.92, 0.96, 1.0), val=0.95, wet=0.85, vary=0.3)
    wal = V3.rock(tint=(0.95, 0.97, 1.0), val=0.95, wet=0.35)
    back = C.M("mortar", colour=(0.10, 0.10, 0.10))
    top = N_ * RISE                                       # height of the upper landing
    AT = A0 + N_ * DA                                     # angle where the steps end
    ad0, ad1 = AT + math.radians(1), AT + math.radians(33)  # the doorway at the stair head
    DHT = 1.75
    asl = math.radians(48)                                # arrow slit
    sl0, sl1, sw = 1.72, 2.62, 0.13
    # the round well, open to the landing passage on the south
    o0, o1 = math.radians(-55), math.radians(235)
    holes = [(ad0 * R, top, ad1 * R, top + DHT), (asl * R - sw / 2, sl0, asl * R + sw / 2, sl1), (math.radians(134) * R, 1.35, math.radians(134) * R + 0.30, 1.70)]
    V3.blocks("WellStones", V3.lay(o0 * R, o1 * R, 0.0, 4.2, holes, row=(0.17, 0.27), run=(0.24, 0.5), depth=0.2, salt=61), wal, V3.ring_fn(0, 0, R), salt=62)
    da = (o1 - o0) / 60
    for k in range(60):                                   # mortar behind, open at slit and door
        a = o0 + da * (k + 0.5)
        if at(a, R + 0.19, 0).y < -1.12:
            continue
        for z0, z1 in ((0.0, 0.5), (0.5, 1.0), (1.0, top), (top, top + DHT), (top + DHT, 4.2)):
            if z0 == top and (ad0 - 0.04 < a < ad1 + 0.04 or abs(a - asl) < 0.09):
                continue
            b = C.box_mesh("WB%d_%d" % (k, int(z0 * 10)), (0.1, da * (R + 0.2) + 0.02, z1 - z0), (0, 0, 0), back)
            b.location = at(a, R + 0.19, (z0 + z1) / 2)
            b.rotation_euler = (0, 0, a)
    # newel, drum by drum
    z, r = 0.0, C.rng(5)
    while z < 4.2:
        h = r.uniform(0.2, 0.3)
        d = C.lathe("Drum%d" % int(z * 100), [(0, 0), (NR - 0.012, 0), (NR, 0.012), (NR, h - 0.014), (NR - 0.012, h - 0.004), (0, h - 0.004)], 40, wal, True)
        d.location = (0, 0, z)
        z += h
    # steps: solid wedges, treads dished by use
    for i in range(N_ + 1):
        a, b = A0 + i * DA, A0 + (i + 1) * DA
        if i == N_:
            b = ad1 + 0.25                               # the upper landing
        zt = RISE * (i + 1) if i < N_ else top
        nu, nr = 14, 14
        v, f = [], []
        for j in range(nr + 1):
            rr = 0.10 + (R + 0.05 - 0.10) * j / nr
            for u in range(nu + 1):
                t = u / nu
                an = a - 0.02 + (b - a + 0.02) * t
                w = math.exp(-((rr - 0.95) / 0.35) ** 2)
                dip = 0.030 * w * (1 - 0.6 * t) if i < N_ else 0.01 * w
                nose = 0.012 * max(0.0, 1 - t / 0.06) ** 2
                v.append(tuple(at(an, rr, zt - dip - nose + 0.0025 * math.sin(rr * 31 + an * 40 + i))))
        for j in range(nr):
            for u in range(nu):
                q = j * (nu + 1) + u
                f.append((q, q + nu + 1, q + nu + 2, q + 1))
        m = len(v)
        for j in range(nr + 1):                          # riser, with its own vertices for a crisp edge
            p = v[j * (nu + 1)]
            v.append(p)
            v.append((p[0], p[1], -0.02 if i == 0 else zt - RISE - 0.06))
        for j in range(nr):
            f.append((m + 2 * j, m + 2 * j + 1, m + 2 * j + 3, m + 2 * j + 2))
        C.mesh_object("Step%d" % i, v, f, wet, True)
    # landing and the passage the camera stands in
    V3.blocks("Landing", [((c[0], c[2] - 4.0, -0.04), (h[0], h[2], 0.042)) for c, h in V3.lay(-2.0, 2.0, 0.0, 6.0, row=(0.4, 0.55), run=(0.45, 0.8), salt=63)], wet, salt=64, rough=0.004, r=0.014)
    C.box_mesh("Under", (6, 10, 0.1), (0, -1, -0.12), back)
    for s in (-1, 1):
        V3.blocks("PassW%d" % s, V3.lay(-4.5, -1.28, 0.0, 3.2, salt=66 + s), wal, V3.plane_fn((s * 1.12, 0, 0), (0, 1, 0), (s, 0, 0)), salt=68 + s)
        C.box_mesh("PassB%d" % s, (0.4, 3.4, 3.2), (s * 1.36, -2.95, 1.6), back)
    for s in (-1, 1):                                     # quoins at the mouth of the passage
        V3.blocks("Quoin%d" % s, [((s * 1.40, -1.24, 0.13 + 0.262 * k), (0.29 + 0.02 * (k % 2), 0.07, 0.128)) for k in range(12)], wal, salt=70 + s)
    C.box_mesh("PassC", (3.4, 3.4, 0.2), (0, -2.95, 2.75), C.M("planks", kind="old", scale=0.5, val=0.5))
    C.box_mesh("WellTop", (4.4, 4.4, 0.2), (0, 0, 4.3), back)
    C.box_mesh("PassEndW", (4, 0.2, 3.4), (0, -4.6, 1.6), back)
    # the slit: grey day, rain streaming past
    sky = C.box_mesh("SlitSky", (0.02, 0.9, 1.6), (0, 0, 0), sc.glow_mat((0.50, 0.56, 0.64), 1.6))
    sky.location = at(asl, R + 0.75, 2.2)
    sky.rotation_euler = (0, 0, asl)
    t = Vector((-math.sin(asl), math.cos(asl), 0))
    for k in range(40):
        y, z1, L = r.uniform(-0.12, 0.12), r.uniform(1.7, 2.8), r.uniform(0.08, 0.25)
        p = at(asl, R + r.uniform(0.3, 0.6), z1) + t * y
        KP.wire("Rain%d" % k, [tuple(p), tuple(p + t * 0.015 - Vector((0, 0, L)))], 0.0011, sc.glow_mat((0.85, 0.9, 1.0), 2.2))
    sc.area("SlitLight", tuple(at(asl, R - 0.06, 2.2)), tuple(at(math.radians(-5), 0.55, 0.5)), 95.0, (0.78, 0.87, 1.0), (0.22, 0.9))
    # the door at the stair head, ajar, lamplight behind
    W = (ad1 - ad0) * R
    dr = sc.rough_boards("TopDoor", W * 1.02, DHT - 0.04, 0.05, salt=90, straps=2)
    pj, q = at(ad1, R + 0.06, top + 0.01), at(ad0, R + 0.06, top)
    dr.location = pj
    dr.rotation_euler = (0, 0, math.atan2(q.y - pj.y, q.x - pj.x) + math.radians(40))
    dr.scale = (1, -1, 1)
    am = (ad0 + ad1) / 2
    gb = C.box_mesh("RoomBeyond", (0.1, 2.2, 2.4), (0, 0, 0), V3.rock(tint=(1.0, 0.85, 0.65), val=1.2))
    gb.location = at(am, R + 1.5, top + 1.0)
    gb.rotation_euler = (0, 0, am)
    C.fire_light("DoorLamp", tuple(at(am, R + 0.85, top + 1.25)), 40.0, 0.08, (1.0, 0.56, 0.24))
    # iron hand rope, sagging between rings
    fe = C.M("iron", kind="forged")
    prev, last = None, False
    for k in range(5):
        a = A0 + math.radians(6) + k * 2.0 * DA
        p = at(a, R - 0.085, RISE * (k * 2.0 + 1) + 0.88)
        if a > ad0 - 0.05:
            a, last = ad0 - 0.06, True
            p = at(a, R - 0.085, top + 0.85)
        KP.wire("RailPin%d" % k, [tuple(at(a, R + 0.05, p.z)), tuple(p)], 0.010, fe)
        e = Vector((-math.sin(a), math.cos(a), 0))
        KP.wire("RailRing%d" % k, [tuple(p + e * 0.028 * math.cos(q_ / 12 * 6.283) + Vector((0, 0, 0.028 * math.sin(q_ / 12 * 6.283)))) for q_ in range(12)], 0.005, fe, cyclic=True)
        if prev:
            a1, p1 = prev
            pts = []
            for i in range(9):
                u = i / 8
                sg = math.sin(math.pi * u)
                pts.append(tuple(at(a1 + (a - a1) * u, R - 0.085 - 0.02 * sg, p1.z + (p.z - p1.z) * u - 0.07 * sg)))
            KP.wire("HandRope%d" % k, pts, 0.013, C.M("iron"))
        prev = (a, p)
        if last:
            break
    # the hooded cloak, dripping
    ac = math.radians(172)
    cp = at(ac, R - 0.05, 1.92)
    KP.wire("CloakPeg", [tuple(at(ac, R + 0.05, 1.90)), tuple(at(ac, R - 0.13, 1.94))], 0.013, C.M("oak", age="worn"))
    wool = C.M("wool", colour=(0.045, 0.015, 0.011), scale=4.0)

    def cloak(x, y):                                     # hung by the hood's point: long gathered folds
        t_ = y + 0.5
        w = float(np.interp(t_, [0, 0.04, 0.12, 0.25, 0.6, 1.0], [0.02, 0.05, 0.085, 0.13, 0.22, 0.30]))
        a_ = x * math.pi * 1.25
        am_ = min(1.0, t_ * 2.2)
        fo = 1 + am_ * (0.22 * math.sin(a_ * 7 + 0.6) + 0.07 * math.sin(a_ * 13 + 2))
        return (w * fo * math.sin(a_) * 1.1, 0.02 + w * 0.55 * fo * (1 + math.cos(a_)) * 0.8, -1.42 * t_ + 0.02 - 0.012 * am_ * math.sin(a_ * 7))
    cl = KP.sheet("Cloak", 1.0, 1.0, 90, 70, wool, cloak, thick=0.005)
    cl.location = cp
    cl.rotation_euler = (0, 0, ac + math.pi / 2)


    def hood(x, y):                                      # the pointed hood hanging down over the gathers
        t_ = y + 0.5
        w = 0.135 * (1 - t_) ** 0.55 * (0.55 + 0.45 * min(1, t_ * 5))
        yy = 0.02 + float(np.interp(t_, [0, 0.35, 1], [0.05, 0.215, 0.20]))
        return (2 * x * w, yy - 0.07 * (2 * x) ** 2 * (1 - 0.5 * t_) + 0.008 * math.sin(x * 14 + t_ * 5), -0.05 - 0.40 * t_)
    hd = KP.sheet("Hood", 1.0, 1.0, 30, 36, wool, hood, thick=0.006)
    hd.location = cp
    hd.rotation_euler = (0, 0, ac + math.pi / 2)
    for i in range(6):                                   # rain standing in the worn hollows of the treads
        w_ = V3.wet_film("Hollow%d" % i, tuple(at(A0 + (i + 0.45) * DA, 0.96, RISE * (i + 1) - 0.016)), 0.27, 0.11, salt=20 + i)
        w_.rotation_euler = (0, 0, A0 + (i + 0.45) * DA)
    V3.wet_film("Pool", tuple(at(ac, R - 0.62, 0.008)), 0.52, 0.34, salt=4)
    V3.wet_film("Pool2", (0.28, -0.75, 0.008), 0.30, 0.17, salt=9)
    # unlit oil lamp in the niche
    an = math.radians(134) + 0.15 / R
    nb = C.box_mesh("NicheBack", (0.04, 0.4, 0.4), (0, 0, 0), back)
    nb.location = at(an, R + 0.26, 1.52)
    nb.rotation_euler = (0, 0, an)
    lp = C.lathe("OilLamp", [(0, 0), (0.045, 0), (0.065, 0.025), (0.055, 0.045), (0.02, 0.05), (0, 0.045)], 28, C.M("clay", colour=(0.45, 0.26, 0.15)), True)
    lp.location = at(an, R + 0.07, 1.35)
    C.light("rain", sun_turn=90.0, photo=False)
    sc.area("PassDay", (0.0, -3.6, 2.5), (0.0, 0.2, 0.6), 22.0, (0.75, 0.84, 1.0), (1.4, 0.6))
    sc.area("WellDay", (-0.3, 0.3, 4.1), (0.2, 0.2, 0.0), 26.0, (0.72, 0.82, 1.0), (1.2, 1.2))
    sc.cam("wide", CAM, TARGET, (0.6, 0.6, 1.2), 8.0)


sc.run("F20", "s_f20", EXPOSURE, build)
