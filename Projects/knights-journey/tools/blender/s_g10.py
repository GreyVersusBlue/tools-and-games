"""S-G10: The Swept Doorstep. Set: messenger-ways. Light: late. Lens: normal.
The messenger's small courtyard: a swept doorstep with the fine arcs of
the broom still in the dust, the broom against the door frame, a handcart
with two sacks parked square to the wall, a stone well with its rope and
pail, an arched passage, a pot of herbs on a ledge. Warm late sun on the
upper wall, everything below in shade."""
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

EXPOSURE = 1.25
CAM = (0.66, 0.0, 1.55)
TARGET = (0.80, 5.8, 0.98)
Y = 5.8


def build():
    V2.install()
    st = V3.rock(tint=(1.0, 0.94, 0.84), val=1.1)
    fn = V3.plane_fn((0, Y, 0), (1, 0, 0), (0, 1, 0))
    D0, D1, DH = -1.18, -0.26, 1.98
    AC, AR_, AZ = 2.78, 0.50, 1.35                        # arched passage
    V4.wall("Main", fn, -3.2, 5.2, 0, 4.6, [(D0, 0, D1, DH), (AC - AR_, 0, AC + AR_, AZ + AR_ + 0.02)], st, salt=171, depth=0.45, row=(0.16, 0.26), run=(0.24, 0.55))
    V4.arch("PassArch", fn, AC, AZ, AR_, thick=0.24, depth=0.5, n=9, salt=173, proud=0.035)
    for s in (-1, 1):
        V3.blocks("PassSide%d" % s, V3.lay(0.4, 3.4, 0, 2.2, salt=175 + s), V3.rock(val=0.8), V3.plane_fn((AC + s * AR_, Y, 0), (0, 1, 0), (s, 0, 0)), salt=177 + s)
    for s in (-1, 1):
        C.box_mesh("PassBack%d" % s, (0.2, 3.2, 2.4), (AC + s * (AR_ + 0.17), Y + 2.0, 1.2), C.M("mortar", colour=(0.10, 0.09, 0.08)))
    C.box_mesh("PassEnd", (2, 0.2, 2.6), (AC, Y + 3.4, 1.3), C.M("limestone", scale=0.4, val=0.6))
    C.box_mesh("PassTop", (1.6, 3.2, 0.2), (AC, Y + 2.0, 2.0), C.M("mortar", colour=(0.15, 0.14, 0.12)))
    V4.wall("LeftW", V3.plane_fn((-2.6, 0, 0), (0, 1, 0), (-1, 0, 0)), -1, Y, 0, 4.6, (), st, salt=179)
    V4.wall("RightW", V3.plane_fn((4.1, 0, 0), (0, 1, 0), (1, 0, 0)), -1, Y, 0, 4.6, (), st, salt=181)
    C.box_mesh("Opposite", (14, 0.4, 4.35), (0.7, -3.4, 2.17), st)      # its shadow fills the court
    flag = V3.rock(tint=(1.0, 0.95, 0.88), val=0.95, vary=0.22, scale=1.2)
    V4.paving("Pave", -2.6, 4.1, 0.6, Y, flag, salt=183)
    # door, frame, lintel, step
    oak = C.M("oak", age="worn", scale=1.4)
    dr = sc.rough_boards("Door", D1 - D0 - 0.02, DH - 0.02, 0.05, salt=185, straps=2, age="dark")
    dr.location = (D0 + 0.01, Y + 0.20, 0.0)
    C.box_mesh("DoorDark", (1.3, 0.05, 2.3), ((D0 + D1) / 2, Y + 0.42, 1.1), C.M("dark"))
    KP.wire("DoorRing", [(D1 - 0.14 + 0.045 * math.sin(a), Y + 0.135, 0.98 + 0.045 * math.cos(a)) for a in np.linspace(0, 6.283, 22)[:-1]], 0.006, C.M("iron", kind="forged"), cyclic=True)
    V3.blocks("Lintel", [(((D0 + D1) / 2, 0.17, DH + 0.11), (0.66, 0.21, 0.11))], V3.rock(val=1.15, vary=0.0), fn, salt=186)
    sx0, sx1, sy0, sz = D0 - 0.16, D1 + 0.16, Y - 0.62, 0.15
    V3.blocks("Step", [(((sx0 + sx1) / 2, (sy0 + Y + 0.2) / 2, sz / 2), ((sx1 - sx0) / 2, (Y + 0.2 - sy0) / 2, sz / 2))], V3.rock(tint=(1.0, 0.95, 0.88), val=1.15, vary=0.0, scale=1.3), salt=187, rough=0.0015, r=0.02)
    # broom marks: fine arcs of dust on the step, and fans on the paving before it
    r = C.rng(7)
    paths = []
    for (cx, cy, R0, R1, a0, a1, z, n) in ((sx0 + 0.10, sy0 - 0.25, 0.35, 1.0, 18, 88, sz + 0.002, 190), (sx1 + 0.05, sy0 - 0.35, 0.45, 1.05, 100, 160, sz + 0.002, 130),
                                           (sx0 + 0.2, sy0 - 1.25, 0.5, 1.2, 25, 95, 0.0035, 240), (sx1 + 0.35, sy0 - 1.3, 0.5, 1.2, 60, 130, 0.0035, 240)):
        for k in range(n):
            R = r.uniform(R0, R1)
            s, e = math.radians(a0 + r.uniform(-4, 14)), math.radians(a1 - r.uniform(-4, 14))
            q = []
            for t in np.linspace(s, e, 12):
                x, y = cx + R * math.cos(t), cy + R * math.sin(t) * 0.8
                on = sx0 + 0.025 < x < sx1 - 0.025 and sy0 + 0.025 < y
                if (z > 0.1) != on or (z < 0.1 and y > sy0 - 0.02):
                    if len(q) > 2:
                        paths.append(q)
                    q = []
                    continue
                q.append((x, y, z))
            if len(q) > 2:
                paths.append(q)
    KD.strands("BroomMarks", paths, 0.0011, C.M("mortar", colour=(0.27, 0.235, 0.185)), radius_tip=0.0006)
    br = V4.broom("Broom", L=1.42, salt=8)
    br.location = (D1 + 0.36, Y - 0.30, 0.0)
    br.rotation_euler = (math.radians(-11), math.radians(-7), 0)
    # handcart, square to the wall
    hc = V4.handcart("Handcart")
    hc.location = (0.95, Y - 0.55, 0)
    for k, (x, y, rz) in enumerate(((0.83, Y - 0.58, 0.3), (1.28, Y - 0.53, 1.9))):
        sk = KP.grain_sack("Sack%d" % k, salt=190 + k)
        bpy.context.view_layer.update()
        zz = [(o.matrix_world @ Vector(c)).z for o in sk.children_recursive if o.type == "MESH" for c in o.bound_box]
        sk.scale = (0.56 / (max(zz) - min(zz)),) * 3
        sk.location = (x, y, 0.435)
        sk.rotation_euler = (0.08, -0.06 + 0.16 * k, rz)
    # ledge with the herb pot, between door and cart
    V3.blocks("Ledge", [((0.55, -0.05, 1.42), (0.22, 0.17, 0.04))], V3.rock(val=1.15, vary=0.0), fn, salt=191)
    pot = C.lathe("HerbPot", [(0, 0), (0.060, 0), (0.085, 0.12), (0.092, 0.125), (0.092, 0.145), (0.080, 0.145), (0.076, 0.12), (0, 0.118)], 36, C.M("clay", colour=(0.52, 0.27, 0.15)), True)
    pot.location = (0.55, Y - 0.12, 1.46)
    r = C.rng(5)
    lv, lf, stems = [], [], []
    for k in range(46):
        a, sp, h = r.uniform(0, 6.283), r.uniform(0.02, 0.11), r.uniform(0.07, 0.20)
        b = Vector((0.55 + 0.04 * math.cos(a), Y - 0.12 + 0.04 * math.sin(a), 1.58))
        t = b + Vector((sp * math.cos(a), sp * math.sin(a), h))
        stems.append([tuple(b), tuple((b + t) / 2 + Vector((0, 0, 0.02))), tuple(t)])
        for j in range(9):
            p = b.lerp(t, 0.25 + 0.75 * j / 8)
            d = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.1, 0.9))).normalized()
            w = d.cross(Vector((0, 0, 1))).normalized() * 0.0065
            i, L = len(lv), r.uniform(0.016, 0.028)
            lv += [tuple(p), tuple(p + d * L * 0.5 + w), tuple(p + d * L), tuple(p + d * L * 0.5 - w)]
            lf.append((i, i + 1, i + 2, i + 3))
    gm = bpy.data.materials.new("HerbGreen")
    gm.use_nodes = True
    bs = next(n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bs.inputs["Base Color"].default_value = (0.075, 0.14, 0.045, 1)
    bs.inputs["Roughness"].default_value = 0.65
    KD.strands("HerbStems", stems, 0.0014, gm)
    C.mesh_object("HerbLeaves", lv, lf, gm, False)
    # the well-head, its posts, windlass, rope and pail
    wx, wy, WR = 2.50, 3.55, 0.46
    n = 11
    cw = 2 * math.pi * (WR + 0.0) / n
    V3.blocks("Well", [(((k + 0.5 * (j % 2)) * cw, 0.09, 0.115 + j * 0.23), (cw / 2 - 0.004, 0.095, 0.112)) for j in range(3) for k in range(n)], V3.rock(val=1.05), V3.ring_fn(wx, wy, WR), salt=193)
    C.lathe("WellDark", [(0, 0.35), (WR, 0.35), (WR + 0.02, 0.0)], 40, C.M("dark"), True).location = (wx, wy, 0)
    for s in (-1, 1):
        p = C.box_mesh("WellPost%d" % s, (0.09, 0.09, 1.75), (wx + s * (WR + 0.09), wy, 0.875), oak)
        C.bevel(p, 0.008)
    bar = C.lathe("Windlass", [(0, -0.66), (0.045, -0.66), (0.045, 0.66), (0, 0.66)], 24, oak, True)
    bar.rotation_euler = (0, math.pi / 2, 0)
    bar.location = (wx, wy, 1.62)
    for k in range(7):
        KP.wire("WindRope%d" % k, [(wx - 0.10 + 0.022 * k, wy + 0.054 * math.cos(a), 1.62 + 0.054 * math.sin(a)) for a in np.linspace(0, 6.283, 14)[:-1]], 0.010, C.M("rope"), cyclic=True)
    KP.wire("PailRope", [(wx + 0.02, wy - 0.056, 1.62), (wx + 0.02, wy - 0.056, 1.15)], 0.010, C.M("rope"))
    KM.place("wooden_bucket_01", (wx + 0.02, wy - 0.056, 0.66), rot_z=0.3, name="Pail", scale=0.85)
    C.light("late", sun_turn=205.0, photo=False, elev=14.0)
    C.sun_lamp(205.0, 14.0, energy=6.0, colour=(1.0, 0.68, 0.36), angle=0.6, name="LateSun")
    sc.area("CourtSky", (0.7, 2.0, 6.5), (0.7, 4.5, 0), 190.0, (0.93, 0.94, 1.0), (5, 5))
    sc.cam("normal", CAM, TARGET, (-0.3, Y - 0.4, 0.5), 6.3)


sc.run("G10", "s_g10", EXPOSURE, build)
