"""U01: Title, Blackthorn Castle. Light: dawn. Lens: wide.

Blackthorn Castle from the road at first light, from a low rise about
ninety metres off: the curtain wall with its corbelled parapets, the
gatehouse between two round drum towers with its gate open, the square
corner towers, the great keep behind with its corner turrets, the hall
and kitchen roofs over the wall. A wet ditch rings it; low dawn haze
lies across the fields and thickens in the ditch; smoke rises straight
from the kitchen chimney. The rutted cart track, puddles in its ruts and a
worn muddy verge, leads the eye across the causeway to the gate. Rough
pasture in the foreground: tussocks, mud, grass blades catching the low
sun. One small cloaked figure with a travel bag walks the track toward the
gate, seen from behind, under 5% of the frame height. A bank out of frame
to the right throws the nearest ground into shadow, so the bottom of the
picture is calm and dark.

    blender -b --factory-startup -P scripts/u01_title.py -- --preview
    blender -b --factory-startup -P scripts/u01_title.py -- --final
"""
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
import kit_terrain as KT

SUN_TURN = 108.0                # sunrise off to the right, a little in front of the castle so first light rakes its face
SUN_ELEV = 5.0
HX, HY = 30.0, 24.0             # curtain wall half extents (outer face)
BASE = 3.0                      # height of the castle platform
CAM_XY = (-12.5, -90.0)
TARGET = (2.0, 0.0, 9.0)
ROAD = [(-17.0, -112.0), (-13.5, -96.0), (-10.0, -84.0), (-5.0, -70.0), (-1.0, -56.0), (0.5, -44.0),
        (0.0, -34.0), (0.0, -26.0)]
FIGURE_ALONG = 44.0             # metres down the road from the camera


def _road_pts(per=12):
    return KP.catmull([Vector((x, y, 0)) for x, y in ROAD], per)


def _dist_to_road(X, Y, pts):
    d = np.full(X.shape, 1e9)
    for a, b in zip(pts[:-1], pts[1:]):
        ax, ay, bx, by = a.x, a.y, b.x, b.y
        vx, vy = bx - ax, by - ay
        L2 = vx * vx + vy * vy + 1e-9
        t = np.clip(((X - ax) * vx + (Y - ay) * vy) / L2, 0, 1)
        d = np.minimum(d, np.hypot(X - (ax + t * vx), Y - (ay + t * vy)))
    return d


def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def ground_fn(pts):
    def fn(X, Y):
        land = 2.0 + 3.5 * KT.fbm(X, Y, 220.0, 5, 3) + 0.8 * KT.fbm(X, Y, 35.0, 3, 9) + 0.25 * KT.fbm(X, Y, 6.0, 3, 4)
        # the low rise the road comes over, under the camera
        land = land + 10.0 * np.exp(-((X + 14.0) ** 2 + (Y + 98.0) ** 2) / 42.0 ** 2)
        # a bank just behind and right of the camera: its dawn shadow lies on the nearest ground
        land = land + 6.0 * np.exp(-((X - 4.0) ** 2 / 8.0 ** 2 + (Y + 98.0) ** 2 / 13.0 ** 2))
        e = np.maximum(np.maximum(np.abs(X) - (HX + 3.0), np.abs(Y) - (HY + 3.0)), 0.0)
        w = _smooth(0.0, 34.0, e)
        z = BASE * (1 - w) + land * w
        # the ditch, broken by the causeway in front of the gate
        ditch = np.where((e > 3.0) & (e < 14.0), np.sin(np.pi * (e - 3.0) / 11.0), 0.0) * 4.5
        cause = _smooth(3.5, 6.5, np.abs(X)) + (Y > 0)
        z = z - ditch * np.clip(cause, 0, 1)
        dr = _dist_to_road(X, Y, pts)
        z = z - 0.12 * (1 - _smooth(1.2, 3.0, dr))
        return z
    return fn


def pasture():
    """Rough pasture: grass of mixed green and straw, with bare mud where
    the vertex attribute 'verge' says the ground is trodden (the track's
    verges, the causeway, gateways) and in scattered wet patches."""
    b = C._NB("pasture")
    b.pbr("brown_mud_02", scale=0.25, tint=(0.80, 0.68, 0.55), sat=0.8, val=0.6, nor_strength=1.0, rough_mul=0.7,
          detile=1.0)
    mud_col = b.bsdf.inputs["Base Color"].links[0].from_socket
    mud_rough = b.bsdf.inputs["Roughness"].links[0].from_socket
    mud_nrm = b.bsdf.inputs["Normal"].links[0].from_socket
    vec = b.coords(1.0)
    green, straw = (0.06, 0.10, 0.03), (0.21, 0.17, 0.075)
    big = b.noise(vec, 0.02, 4, 0.6)
    mid = b.noise(vec, 0.25, 4, 0.6)
    fine = b.noise(vec, 9.0, 3, 0.7)
    c = b.ramp(big.outputs["Fac"], green, straw, 0.35, 0.72)
    col = b.mix(b.math("MULTIPLY", b.band(mid.outputs["Fac"], 0.45, 0.7), 0.5), c.outputs[0],
                tuple(x * 0.5 for x in green))
    col = b.mix(b.math("MULTIPLY", fine.outputs["Fac"], 0.3), col, tuple(x * 1.3 for x in straw))
    gbump = b.bump(fine.outputs["Fac"], 0.5, 0.05)
    at = b.n("ShaderNodeAttribute", _attribute_name="verge")
    wet = b.noise(vec, 0.06, 4, 0.6)
    brk = b.noise(vec, 1.2, 5, 0.6)
    m = b.math("ADD", b.math("MULTIPLY", at.outputs["Fac"], 1.4), b.math("MULTIPLY", b.band(wet.outputs["Fac"], 0.66, 0.74), 0.7))
    m = b.band(b.math("SUBTRACT", m, b.math("MULTIPLY", brk.outputs["Fac"], 0.8)), 0.15, 0.45)
    b.link(b.mix(m, col, mud_col), b.bsdf.inputs["Base Color"])
    rr = b.n("ShaderNodeMix", _data_type="FLOAT")
    b.link(m, rr.inputs["Factor"])
    rr.inputs[2].default_value = 0.95
    b.link(mud_rough, rr.inputs[3])
    b.link(rr.outputs[0], b.bsdf.inputs["Roughness"])
    nv = b.n("ShaderNodeMix", _data_type="VECTOR")
    b.link(m, nv.inputs["Factor"])
    b.link(gbump.outputs[0], nv.inputs[4])
    b.link(mud_nrm, nv.inputs[5])
    b.link(nv.outputs[1], b.bsdf.inputs["Normal"])
    b.set(Specular_IOR_Level=0.3)
    return b.m


def verge_attribute(ground, pts):
    me = ground.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    X, Y = co[:, 0].astype(np.float64), co[:, 1].astype(np.float64)
    d = _dist_to_road(X, Y, pts)
    v = 1 - _smooth(1.3, 3.6 + 1.5 * KT.fbm(X, Y, 9.0, 2, 5), d)
    e = np.maximum(np.maximum(np.abs(X) - (HX + 3.0), np.abs(Y) - (HY + 3.0)), 0.0)
    v = np.maximum(v, 0.55 * (1 - _smooth(0.0, 4.0, e)) * (np.abs(X) < 14) * (Y < 0))   # trodden ground before the gate
    at = me.attributes.new("verge", "FLOAT", "POINT")
    at.data.foreach_set("value", v.astype(np.float32))


def road_strip(pts, zf, width=2.6):
    """The cart track: a ribbon laid on the ground with a raised grassy
    crown, two sunk wheel ruts of wet mud, and puddles lying in the ruts."""
    verts, faces, mats = [], [], []
    n = len(pts)
    K = 9
    us = [(k / (K - 1) - 0.5) for k in range(K)]
    prof = [0.03 - 0.075 * math.exp(-((abs(u) - 0.27) / 0.08) ** 2) for u in us]
    rut_pts = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        side = Vector((-t.y, t.x, 0))
        for k, u in enumerate(us):
            q = p + side * u * width
            z = float(zf(np.array([q.x]), np.array([q.y]))[0]) + 0.08 + prof[k]
            verts.append((q.x, q.y, z))
        rut_pts.append((p, side, t))
    for i in range(n - 1):
        for k in range(K - 1):
            a = i * K + k
            faces.append((a, a + 1, a + K + 1, a + K))
            um = abs((us[k] + us[k + 1]) / 2)
            mats.append(1 if 0.17 < um < 0.37 else 0)
    ob = C.mesh_object("Road", verts, faces, C.M("packed_earth", scale=0.5, val=0.45), True)
    ob.data.materials.append(C.M("mud", scale=0.35))
    ob.data.polygons.foreach_set("material_index", mats)
    # puddles in the ruts, catching the dawn sky
    r = C.rng(91)
    for k in range(14):
        i = r.randint(3, n - 8)
        p, side, t = rut_pts[i]
        s_ = r.choice((-1, 1))
        q = p + side * s_ * 0.27 * width
        z = float(zf(np.array([q.x]), np.array([q.y]))[0]) + 0.08 + 0.03 - 0.075 + 0.012
        pd = KD.puddle("Puddle%d" % k, r.uniform(0.18, 0.32), salt=92 + k, z=0.0, stretch=(r.uniform(1.6, 3.2), 0.55))
        pd.location = (q.x, q.y, z)
        pd.rotation_euler = (0, 0, math.atan2(t.y, t.x))
    return ob


def _pl(name, cx, cy, w, d, z0, h, out, mat):
    """Battered plinth: a sloped skirt round the foot of a tower or wall."""
    v = [(cx - w / 2 - out, cy - d / 2 - out, z0), (cx + w / 2 + out, cy - d / 2 - out, z0),
         (cx + w / 2 + out, cy + d / 2 + out, z0), (cx - w / 2 - out, cy + d / 2 + out, z0),
         (cx - w / 2, cy - d / 2, z0 + h), (cx + w / 2, cy - d / 2, z0 + h),
         (cx + w / 2, cy + d / 2, z0 + h), (cx - w / 2, cy + d / 2, z0 + h)]
    return C.mesh_object(name, v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], mat)


def _parapet(name, cx, cy, w, d, ztop, mat, out=0.5, sides=(1, 1, 1, 1)):
    """A corbelled parapet round a tower top: the parapet stands out from
    the wall face on a row of stone corbels, with merlons along its top.
    sides: (south, north, west, east) faces to build."""
    parts = []
    t = 0.6
    S, N, W, E = sides
    faces = []
    if S:
        faces.append(("s", (cx, cy - d / 2 - out + t / 2), (w + 2 * out, t), "X", cy - d / 2 - out / 2))
    if N:
        faces.append(("n", (cx, cy + d / 2 + out - t / 2), (w + 2 * out, t), "X", cy + d / 2 + out / 2))
    if W:
        faces.append(("w", (cx - w / 2 - out + t / 2, cy), (t, d + 2 * out), "Y", cx - w / 2 - out / 2))
    if E:
        faces.append(("e", (cx + w / 2 + out - t / 2, cy), (t, d + 2 * out), "Y", cx + w / 2 + out / 2))
    for tag, (px, py), (sx, sy), ax, line in faces:
        parts.append(C.box_mesh("%s_par%s" % (name, tag), (sx, sy, 1.1), (px, py, ztop + 0.55), mat))
        L = sx if ax == "X" else sy
        nc = max(2, int(L / 1.15))
        for i in range(nc):
            u = -L / 2 + (i + 0.5) * L / nc
            if ax == "X":
                parts.append(C.box_mesh("%s_cb%s%d" % (name, tag, i), (0.42, out + 0.05, 0.75), (px + u, line, ztop - 0.38), mat))
            else:
                parts.append(C.box_mesh("%s_cb%s%d" % (name, tag, i), (out + 0.05, 0.42, 0.75), (line, py + u, ztop - 0.38), mat))
        if ax == "X":
            parts += KA.merlons("%s_m%s" % (name, tag), px - sx / 2, px + sx / 2, ztop + 1.1, t, mat, w=1.0, h=1.15,
                                gap=0.75, y=py)
        else:
            parts += KA.merlons("%s_m%s" % (name, tag), py - sy / 2, py + sy / 2, ztop + 1.1, t, mat, w=1.0, h=1.15,
                                gap=0.75, y=px, axis="Y")
    return parts


def _slit(name, x, y, z, face="s", h=1.6):
    """An arrow slit with a dressed-stone surround."""
    dark, ash = C.M("dark"), C.M("ashlar", scale=0.5)
    if face in ("s", "n"):
        sy = -1 if face == "s" else 1
        return [C.box_mesh(name + "_s", (0.75, 0.08, h + 0.5), (x, y + sy * 0.03, z), ash),
                C.box_mesh(name, (0.2, 0.1, h), (x, y + sy * 0.08, z), dark)]
    sx = -1 if face == "w" else 1
    return [C.box_mesh(name + "_s", (0.08, 0.75, h + 0.5), (x + sx * 0.03, y, z), ash),
            C.box_mesh(name, (0.1, 0.2, h), (x + sx * 0.08, y, z), dark)]


def _window(name, x, y, z, w=1.0, h=1.9):
    """A round-headed window on a south face, dark inside, dressed surround."""
    dark, ash = C.M("dark"), C.M("ashlar", scale=0.5)
    parts = [C.box_mesh(name + "_s", (w + 0.6, 0.1, h + 0.7), (x, y - 0.03, z + 0.2), ash),
             C.box_mesh(name, (w, 0.14, h), (x, y - 0.06, z), dark)]
    hd = C.lathe(name + "_hd", [(0, 0), (w / 2, 0), (w / 2, 0.14), (0, 0.14)], 16, dark, False)
    hd.rotation_euler = (math.radians(90), 0, 0)
    hd.location = (x, y - 0.06 + 0.07, z + h / 2)
    parts.append(hd)
    return parts


def castle(stone):
    z0 = BASE - 1.0
    top = BASE + 10.0
    th = 2.6
    parts = []
    # curtain walls: battered foot, a string course, corbelled parapet with merlons
    gx = 9.5                      # the curtain stops at the drum towers either side of the gate
    segs = [((-HX, -HY), (-gx, -HY)), ((gx, -HY), (HX, -HY)), ((HX, -HY), (HX, HY)), ((-HX, -HY), (-HX, HY)),
            ((-HX, HY), (HX, HY))]
    for i, ((ax, ay), (bx, by)) in enumerate(segs):
        if ay == by:
            sgn = 1 if ay < 0 else -1
            cy = ay + th / 2 * sgn
            parts.append(C.box_mesh("Curtain%d" % i, (bx - ax, th, top - z0), ((ax + bx) / 2, cy, (z0 + top) / 2), stone))
            parts.append(_pl("CurtPl%d" % i, (ax + bx) / 2, cy, bx - ax, th, z0, 3.0, 0.9, stone))
            parts += _parapet("CurtP%d" % i, (ax + bx) / 2, cy, bx - ax, th, top, stone, out=0.4,
                              sides=(1 if ay < 0 else 0, 1 if ay > 0 else 0, 0, 0))
            parts.append(C.box_mesh("CurtC%d" % i, (bx - ax, th + 0.5, 0.3), ((ax + bx) / 2, cy, BASE + 4.5), stone))
        else:
            sgn = 1 if ax > 0 else -1
            cx = ax - th / 2 * sgn
            parts.append(C.box_mesh("Curtain%d" % i, (th, by - ay, top - z0), (cx, (ay + by) / 2, (z0 + top) / 2), stone))
            parts.append(_pl("CurtPl%d" % i, cx, (ay + by) / 2, th, by - ay, z0, 3.0, 0.9, stone))
            parts += _parapet("CurtP%d" % i, cx, (ay + by) / 2, th, by - ay, top, stone, out=0.4,
                              sides=(0, 0, 1 if ax < 0 else 0, 1 if ax > 0 else 0))
    # the two square corner towers at the front, and two at the back
    for s in (-1, 1):
        for yy, tag in ((-HY, "F"), (HY, "B")):
            tx, th_ = s * HX, 18.0
            parts.append(C.box_mesh("Tower%s%d" % (tag, s), (10.0, 10.0, th_), (tx, yy, z0 + th_ / 2), stone))
            parts.append(_pl("TowerPl%s%d" % (tag, s), tx, yy, 10.0, 10.0, z0, 4.0, 1.4, stone))
            parts.append(C.box_mesh("TowerC%s%d" % (tag, s), (10.5, 10.5, 0.35), (tx, yy, BASE + 6.5), stone))
            parts += _parapet("TowerP%s%d" % (tag, s), tx, yy, 10.0, 10.0, z0 + th_, stone)
        for k, zz in enumerate((BASE + 4.0, BASE + 9.0, BASE + 13.5)):
            parts += _slit("TSlit%d_%d" % (s, k), s * HX + s * (1.8 if k != 1 else -1.8), -HY - 5.0, zz, "s")
        parts += _slit("TSlitW%d" % s, s * HX + s * 5.0, -HY + 1.0, BASE + 9.0, "e" if s > 0 else "w")
    # the gatehouse: a block with the arched passage, flanked by two round
    # drum towers that stand out in front of it
    gw, gh, gd = 13.0, 15.5, 11.0
    gy = -HY - 1.2
    gate = KA.arched_panel("Gatehouse", gw, gh, gd, [(gw / 2, 4.0, 3.4)], stone, kind="round")
    gate.location = (-gw / 2, gy, z0 + 1.0)
    parts.append(gate)
    parts += _parapet("GateP", 0.0, gy, gw, gd, z0 + 1.0 + gh, stone, out=0.45)
    front = gy - gd / 2
    parts.append(_window("GateWin", 0.0, front, BASE + 10.0, 1.1, 2.0))
    # a dark gate passage and the portcullis raised into it
    parts.append(C.box_mesh("GatePassage", (3.8, gd - 1.0, 5.0), (0.0, gy, z0 + 1.0 + 2.5), C.M("dark")))
    parts.append(C.box_mesh("Portcullis", (4.0, 0.12, 1.2), (0.0, front + 0.6, z0 + 1.0 + 5.4),
                            C.M("iron")))
    for s in (-1, 1):
        lf = C.box_mesh("GateLeaf%d" % s, (0.15, 2.0, 5.0), (s * 1.9, gy + gd / 2 - 1.6, BASE + 2.5),
                        C.M("planks", kind="gate", scale=0.6))
        parts.append(lf)
        # drum tower: battered foot, a plain shaft, a corbelled parapet ring
        dr, dh = 3.9, gh + 3.0
        dx, dy = s * (gw / 2 + 0.6), front + 1.2
        prof = [(dr + 1.3, 0.0), (dr, 4.0), (dr, dh - 1.0), (dr + 0.45, dh - 0.2), (dr + 0.45, dh + 1.0),
                (dr - 0.15, dh + 1.0), (dr - 0.15, dh + 0.4), (0.0, dh + 0.4)]
        drum = C.lathe("Drum%d" % s, prof, 40, stone, False)
        drum.location = (dx, dy, z0)
        parts.append(drum)
        for k in range(14):
            a = 2 * math.pi * k / 14
            # built at the origin, then turned and moved (box_mesh bakes its centre into the mesh)
            mm = C.box_mesh("DrumM%d_%d" % (s, k), (1.0, 0.55, 1.15), (0, 0, 0), stone)
            mm.rotation_euler = (0, 0, a + math.pi / 2)
            mm.location = (dx + (dr + 0.15) * math.cos(a), dy + (dr + 0.15) * math.sin(a), z0 + dh + 1.0 + 0.575)
            parts.append(mm)
        for k, zz in enumerate((BASE + 5.0, BASE + 10.5)):
            a = -math.pi / 2 + s * 0.55
            sl = C.box_mesh("DrumSlit%d_%d" % (s, k), (0.2, 0.12, 1.6), (0, 0, 0), C.M("dark"))
            sl.rotation_euler = (0, 0, a + math.pi / 2)
            sl.location = (dx + (dr + 0.02) * math.cos(a), dy + (dr + 0.02) * math.sin(a), zz)
            parts.append(sl)
    # the keep: corner buttresses, corner turrets above the roof, windows
    kx, ky, kw, kh = 9.0, 7.0, 16.0, 27.0
    parts.append(C.box_mesh("Keep", (kw, kw, kh), (kx, ky, z0 + kh / 2), stone))
    parts.append(_pl("KeepPl", kx, ky, kw, kw, z0, 4.0, 1.2, stone))
    parts += _parapet("KeepP", kx, ky, kw, kw, z0 + kh, stone)
    for sx in (-1, 0, 1):
        bw = 2.2 if sx else 1.4
        parts.append(C.box_mesh("KeepBut%d" % sx, (bw, 0.8, kh - 1.5),
                                (kx + sx * (kw / 2 - bw / 2), ky - kw / 2 - 0.4, z0 + (kh - 1.5) / 2), stone))
    for cx_ in (-1, 1):
        for cy_ in (-1, 1):
            tx, ty = kx + cx_ * (kw / 2 - 1.8), ky + cy_ * (kw / 2 - 1.8)
            parts.append(C.box_mesh("KeepTur%d%d" % (cx_, cy_), (3.6, 3.6, 4.5), (tx, ty, z0 + kh + 1.1 + 2.25), stone))
            parts += KA.tower("KeepTurT%d%d" % (cx_, cy_), 3.6, 3.6, 0.01, stone, True,
                              loc=(tx, ty, z0 + kh + 1.1 + 4.5))
    for k, dx in enumerate((-3.6, 3.6)):
        parts += _window("KeepWin%d" % k, kx + dx, ky - kw / 2 - 0.8, BASE + 17.5, 1.0, 2.0)
        parts += _slit("KeepSlit%d" % k, kx + dx, ky - kw / 2 - 0.8, BASE + 10.5, "s")
    parts += _window("KeepWinT", kx, ky - kw / 2 - 0.8, BASE + 22.0, 0.9, 1.7)
    # inner buildings whose roofs show over the wall: the hall and the kitchen
    roof = C.M("thatch")
    for nm, (cx, cy, w, d, h) in (("Hall", (-4.0, 17.0, 24.0, 9.0, 7.5)), ("Kitchen", (-19.0, 9.0, 9.0, 8.0, 6.0))):
        parts.append(C.box_mesh(nm, (w, d, h), (cx, cy, BASE + h / 2), stone))
        rf = C.mesh_object(nm + "Roof", [(cx - w / 2 - 0.4, cy - d / 2 - 0.5, BASE + h), (cx + w / 2 + 0.4, cy - d / 2 - 0.5, BASE + h),
                                          (cx + w / 2 + 0.4, cy + d / 2 + 0.5, BASE + h), (cx - w / 2 - 0.4, cy + d / 2 + 0.5, BASE + h),
                                          (cx - w / 2 - 0.4, cy, BASE + h + d * 0.6), (cx + w / 2 + 0.4, cy, BASE + h + d * 0.6)],
                           [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)], roof)
        parts.append(rf)
    chim = (-21.5, 9.0)
    parts.append(C.box_mesh("Chimney", (1.5, 1.5, 17.5), (chim[0], chim[1], BASE + 17.5 / 2), stone))
    # dark water lying in the ditch
    wm = bpy.data.materials.new("ditch_water")
    bs = next(nd for nd in wm.node_tree.nodes if nd.type == "BSDF_PRINCIPLED")
    bs.inputs["Base Color"].default_value = (0.012, 0.016, 0.015, 1)
    bs.inputs["Roughness"].default_value = 0.06
    C.box_mesh("DitchWater", (2 * (HX + 19), 2 * (HY + 19), 0.02), (0, 0, -0.9), wm)
    return Vector((chim[0], chim[1], BASE + 17.5))


def ground_haze(density=0.02, colour=(0.95, 0.86, 0.80)):
    """Dawn haze lying low across the land: thickest just above the
    ground, gone by about eight metres up, deeper still in the ditch,
    broken into slow drifts. No box edges in view."""
    HXo, HYo = HX + 3.0, HY + 3.0
    lo, hi = (-420.0, -140.0, -3.0), (420.0, 700.0, 12.0)

    def build(nt, v):
        v.inputs["Color"].default_value = (*colour, 1)
        v.inputs["Anisotropy"].default_value = 0.55
        N = nt.nodes
        L = nt.links

        def m(op, a, b=None):
            n = N.new("ShaderNodeMath")
            n.operation = op
            for i, x in enumerate((a, b)):
                if x is None:
                    continue
                if isinstance(x, (int, float)):
                    n.inputs[i].default_value = x
                else:
                    L.new(x, n.inputs[i])
            return n.outputs[0]

        def ss(x, a, b, flip=False):
            n = N.new("ShaderNodeMapRange")
            n.interpolation_type = "SMOOTHSTEP"
            n.inputs["From Min"].default_value = a
            n.inputs["From Max"].default_value = b
            n.inputs["To Min"].default_value = 1.0 if flip else 0.0
            n.inputs["To Max"].default_value = 0.0 if flip else 1.0
            L.new(x, n.inputs["Value"])
            return n.outputs[0]
        tc = N.new("ShaderNodeTexCoord")
        sep = N.new("ShaderNodeSeparateXYZ")
        L.new(tc.outputs["Object"], sep.inputs[0])
        # the volume box's mesh is built in place, so object coords are world coords
        z, wx, wy = sep.outputs["Z"], sep.outputs["X"], sep.outputs["Y"]
        layer = m("POWER", ss(z, -1.0, 8.0, True), 1.7)
        ex = m("SUBTRACT", m("ABSOLUTE", wx), HXo)
        ey = m("SUBTRACT", m("ABSOLUTE", wy), HYo)
        e = m("MAXIMUM", ex, ey)
        ring = m("MULTIPLY", m("MULTIPLY", ss(e, 1.0, 5.0), ss(e, 11.0, 18.0, True)), ss(z, -1.5, BASE + 2.0, True))
        nz = N.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = 0.012
        nz.inputs["Detail"].default_value = 4.0
        L.new(tc.outputs["Object"], nz.inputs["Vector"])
        drift = ss(nz.outputs["Fac"], 0.42, 0.62)
        d = m("ADD", m("MULTIPLY", layer, m("ADD", m("MULTIPLY", drift, 0.9), 0.1)), m("MULTIPLY", m("MULTIPLY", ring, drift), 1.2))
        # fade near the camera so the near grass stays crisp
        dc = m("SUBTRACT", wy, CAM_XY[1])
        d = m("MULTIPLY", d, ss(dc, 6.0, 30.0))
        L.new(m("MULTIPLY", d, density), v.inputs["Density"])
    return KT._vol_box("GroundHaze", lo, hi, build)


def grass(fn, pts, cam_xy, look, n_blades=380000, n_tufts=1100, salt=81):
    """Grass blades and tussocks in the near pasture, inside the view and
    off the track (a thin strip of grass runs along the track's crown)."""
    r = np.random.default_rng(salt)
    cx, cy = cam_xy
    a0 = math.atan2(look[1], look[0])
    # blades: log-spaced in distance so they cover the frame evenly
    u = r.random(n_blades)
    dist = 1.2 * (78.0 / 1.2) ** u
    ang = a0 + r.uniform(-0.75, 0.75, n_blades)
    X = cx + dist * np.cos(ang)
    Y = cy + dist * np.sin(ang)
    dr = _dist_to_road(X, Y, pts)
    keep = (dr > 1.05) | (dr < 0.18)
    X, Y, dr, dist = X[keep], Y[keep], dr[keep], dist[keep]
    Z = fn(X, Y)
    clump = KT.fbm(X, Y, 3.0, 3, 21)
    H = (0.10 + 0.32 * np.clip(clump * 1.6 - 0.2, 0, 1)) * r.uniform(0.6, 1.3, len(X))
    H = np.where(dr < 0.18, H * 0.55, H)
    H = np.where(dr < 2.4, H * (0.5 + 0.5 * _smooth(1.25, 2.4, dr)), H)   # trodden verge grass is short
    la = r.uniform(0, 2 * math.pi, len(X))
    lean = r.uniform(0.15, 0.55, len(X))
    paths = []
    for i in range(len(X)):
        h, l = H[i], lean[i] * H[i]
        dx, dy = math.cos(la[i]) * l, math.sin(la[i]) * l
        b = (X[i], Y[i], Z[i] - 0.02)
        paths.append([b, (X[i] + dx * 0.25, Y[i] + dy * 0.25, Z[i] + h * 0.55),
                      (X[i] + dx * 0.7, Y[i] + dy * 0.7, Z[i] + h * 0.9), (X[i] + dx, Y[i] + dy, Z[i] + h * 0.95)])
    # tussocks: dense clumps of longer, drier blades arching outward
    u = r.random(n_tufts)
    dist = 2.0 * (65.0 / 2.0) ** u
    ang = a0 + r.uniform(-0.75, 0.75, n_tufts)
    TX, TY = cx + dist * np.cos(ang), cy + dist * np.sin(ang)
    ok = _dist_to_road(TX, TY, pts) > 1.8
    for tx, ty in zip(TX[ok], TY[ok]):
        tz = float(fn(np.array([tx]), np.array([ty]))[0])
        nb = int(r.integers(30, 70))
        for k in range(nb):
            a = r.uniform(0, 2 * math.pi)
            rr = r.uniform(0, 0.12)
            bx, by = tx + rr * math.cos(a), ty + rr * math.sin(a)
            h = r.uniform(0.3, 0.65)
            o = r.uniform(0.15, 0.45) * h
            paths.append([(bx, by, tz - 0.02), (bx + math.cos(a) * o * 0.3, by + math.sin(a) * o * 0.3, tz + h * 0.6),
                          (bx + math.cos(a) * o * 0.8, by + math.sin(a) * o * 0.8, tz + h * 0.85),
                          (bx + math.cos(a) * o * 1.2, by + math.sin(a) * o * 1.2, tz + h * 0.7)])
    b = C._NB("grass_blade")
    hi = b.n("ShaderNodeHairInfo")
    c = b.ramp(hi.outputs["Random"], (0.03, 0.055, 0.016), (0.24, 0.20, 0.09), 0.3, 0.95)
    b.link(c.outputs[0], b.bsdf.inputs["Base Color"])
    b.set(Roughness=0.55, Specular_IOR_Level=0.35, Subsurface_Weight=0.25, Subsurface_Radius=(0.02, 0.04, 0.01),
          Subsurface_Scale=0.003)
    return KD.strands("Grass", paths, 0.0018, b.m, radius_tip=0.0004)


def traveller(pts, cam):
    """The reader: a small cloaked figure with a travel bag on the track,
    walking away toward the gate."""
    L = 0.0
    camp = Vector((CAM_XY[0], CAM_XY[1], 0))
    i0 = min(range(len(pts)), key=lambda i: (pts[i] - camp).length)
    for i in range(i0, len(pts) - 1):
        L += (pts[i + 1] - pts[i]).length
        if L >= FIGURE_ALONG:
            break
    p = pts[i]
    d = (pts[i + 1] - pts[i]).normalized()
    fig = KF.cloaked_figure("Traveller", C.M("wool", colour=(0.13, 0.11, 0.09)), 1.65)
    bag = C.box_mesh("TravellerBag", (0.30, 0.13, 0.24), (0.21, 0.02, 0.86), C.M("worn_leather"))
    bag.parent = fig
    return fig, p, math.atan2(d.x, -d.y)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=C.LIGHT["dawn"]["exposure"])
    pts = _road_pts()
    fn = ground_fn(pts)
    ground, Z = KT.heightfield("Ground", -420, 420, -140, 760, 620, 640, fn, pasture(), py=2.1)
    verge_attribute(ground, pts)
    road_strip(pts, fn)
    stone = C.M("limestone", scale=0.22, val=1.0, grime=1.8, z0=BASE)
    chim = castle(stone)
    zc = float(fn(np.array([CAM_XY[0]]), np.array([CAM_XY[1]]))[0])
    cam = C.camera("wide", (CAM_XY[0], CAM_XY[1], zc + 1.7), TARGET)
    grass(fn, pts, CAM_XY, (TARGET[0] - CAM_XY[0], TARGET[1] - CAM_XY[1]))
    fig, p, rot = traveller(pts, cam)
    zf = float(fn(np.array([p.x]), np.array([p.y]))[0]) + 0.06
    KF.place(fig, (p.x, p.y, zf), rot, cam, max_frac=0.05)
    # a few distant field trees (the only CC0 tree on disk reads a little
    # Mediterranean close up, so they stay small and far off)
    h = KM.size("island_tree_02").z
    r = C.rng(77)
    spots = [(-85, -30), (-110, 40), (-60, 110), (75, 120), (150, 60), (-160, -20), (-30, 170), (40, 190),
             (110, -20), (-140, 90)]
    for k, (x, y) in enumerate(spots):
        s = r.uniform(7.0, 10.0) / h
        zt = float(fn(np.array([float(x)]), np.array([float(y)]))[0]) - 0.2
        KM.place("island_tree_02", (x, y, zt), r.uniform(0, 6.28), s, name="Tree%d" % k)
    C.light("dawn", sun_turn=SUN_TURN)
    # the sky photo's sun sits low behind thin cloud and gives almost no
    # direct light; a sun lamp from the same direction adds the raking
    # first light on the stone (noted in the report)
    el = math.radians(SUN_ELEV)
    az = math.radians(SUN_TURN)
    d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    sl = bpy.data.lights.new("FirstLight", "SUN")
    sl.energy, sl.color, sl.angle = 8.0, (1.0, 0.60, 0.36), math.radians(0.6)
    so = bpy.data.objects.new("FirstLight", sl)
    C.link(so)
    so.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    # dawn haze lying low over the fields and in the ditch
    ground_haze(0.009)
    KT.smoke("KitchenSmoke", (chim.x, chim.y, chim.z), height=30.0, width=4.0, drift=(2.0, 1.0), density=1.2,
             colour=(0.70, 0.68, 0.68))
    C.haze(0.00025, (0.90, 0.84, 0.80), 0.5, extent=1500.0, top=250.0)
    # the mist is a few metres thick inside a 3 km haze box: march volumes in
    # finer steps or the mist is stepped straight over
    sc = bpy.context.scene
    sc.cycles.volume_step_rate = 0.1
    sc.cycles.volume_max_steps = 4096
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("title", kind="title")
    C.write_log("u01_title")


main()
