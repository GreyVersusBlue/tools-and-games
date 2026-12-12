"""S-E13: Half a Truth. Set: messenger-ways. Light: night-torch. Lens: table.
Second rework pass. Face-on to a niche in the stone at the corner of a
dim corridor: a tallow candle drips in a pewter dish that stands on a
sheet of parchment; the near half droops over the edge of the sill with
faint code marks, the rest is folded away under the dish. At the right
the corridor runs back into the dark, a satchel on a peg, a studded door
ajar at its end."""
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

EXPOSURE = 0.9
SZ = 1.10                              # niche sill
NX0, NX1, NH = -0.50, 0.04, 0.50       # niche in the wall at y = 0
CX = 0.27                              # the corner; the corridor opens right of it
RX, YE, H = 1.38, 4.6, 2.6
CAM = (0.06, -1.62, 1.52)
TARGET = (0.07, 0.0, 1.245)


def build():
    V2.install()
    st, dk = V3.rock(val=0.95), V3.rock(val=0.6)
    back = C.M("mortar", colour=(0.22, 0.20, 0.17))
    fl = C.M("flagstone", scale=0.5, val=0.7)
    # the corner wall, with the niche cut through its face
    nmid = (NX0 + NX1) / 2
    for nm, a, b, z0, z1 in (("L", -2.0, NX0 - 0.03, 0, H), ("R", NX1 + 0.03, CX - 0.03, 0, H), ("B", NX0 - 0.03, NX1 + 0.03, 0, SZ - 0.03), ("T", NX0 - 0.03, NX1 + 0.03, SZ + NH + 0.03, H)):
        C.box_mesh("Corner" + nm, (b - a, 0.46, z1 - z0), ((a + b) / 2, 0.30, (z0 + z1) / 2), back)
    V3.blocks("CornerStones", V3.lay(-1.3, CX, 0.0, 2.3, [(NX0, SZ - 0.07, NX1, SZ + NH + 0.15)], row=(0.13, 0.21), run=(0.18, 0.42), salt=2), st, V3.plane_fn((0, 0.02, 0), (1, 0, 0), (0, 1, 0)), salt=3)
    V3.blocks("SillLintel", [((nmid, 0.16, SZ - 0.035), (0.31, 0.19, 0.034)), ((nmid, 0.12, SZ + NH + 0.075), (0.36, 0.14, 0.072))], V3.rock(val=1.05, vary=0.1), salt=4, rough=0.004)
    V3.blocks("NicheBack", V3.lay(NX0 - 0.05, NX1 + 0.05, SZ, SZ + NH, row=(0.10, 0.17), run=(0.12, 0.26), salt=5), st, V3.plane_fn((0, 0.40, 0), (1, 0, 0), (0, 1, 0)), salt=6)
    for s, x in ((-1, NX0), (1, NX1)):
        V3.blocks("NicheSide%d" % s, V3.lay(0.0, 0.42, SZ, SZ + NH, row=(0.12, 0.19), run=(0.14, 0.26), salt=8 + s), st, V3.plane_fn((x, 0.04, 0), (0, 1, 0), (s, 0, 0)), salt=9 + s)
    # corridor: left wall runs back from the corner, right wall, end wall with the door
    V3.blocks("CorrL", V3.lay(0.0, YE, 0.0, H, salt=11), st, V3.plane_fn((CX, 0.02, 0), (0, 1, 0), (-1, 0, 0)), salt=12)
    V3.blocks("CorrR", V3.lay(-2.5, YE, 0.0, H, salt=13), st, V3.plane_fn((RX, 0, 0), (0, 1, 0), (1, 0, 0)), salt=14)
    C.box_mesh("CorrLBack", (0.2, YE, H), (CX - 0.13, YE / 2 + 0.5, H / 2), back)
    C.box_mesh("CorrRBack", (0.5, YE + 3.0, H), (RX + 0.28, 1.0, H / 2), back)
    D0, D1, DH = 0.42, 1.26, 1.95
    V3.blocks("EndWall", V3.lay(CX - 0.1, RX + 0.1, 0.0, H, [(D0, 0.0, D1, DH)], salt=15), st, V3.plane_fn((0, YE, 0), (1, 0, 0), (0, 1, 0)), salt=16)
    C.box_mesh("EndBack", (3.0, 0.1, H), (0.8, YE + 1.5, H / 2), dk)
    C.box_mesh("Floor", (6, 10, 0.1), (0, 2.0, -0.05), fl)
    C.box_mesh("Ceil", (6, 10, 0.1), (0, 2.0, H + 0.05), C.M("planks", kind="old", scale=0.5, val=0.5))
    dr = KD.plank_door("StudDoor", D1 - D0, DH - 0.03, 0.07, kind="old", straps=3, studs=True, salt=1002)
    dr.location = (D0, YE + 0.05, 0)
    dr.rotation_euler = (0, 0, math.radians(38))
    # candle in its pewter dish, standing on the note
    cx, cy = -0.19, 0.095
    cd = KD.candle("Candle", h=0.12, r=0.016, holder="pewter", lit=True, salt=1001, glow=1.2)
    cd.location = (cx, cy, SZ + 0.006)
    for k, (dx, dy, r_) in enumerate(((0.022, -0.026, 0.011), (0.040, -0.012, 0.008), (-0.030, -0.020, 0.009), (0.012, -0.044, 0.012))):
        w = C.lathe("Drip%d" % k, [(0, 0), (r_, 0), (r_ * 0.8, r_ * 0.5), (0, r_ * 0.7)], 18, C.M("beeswax"), True, jitter=0.1, salt=k)
        w.location = (cx + dx, cy + dy, SZ + 0.017)

    def note(x, y):
        s = 0.5 - y                                     # 0 at the fold under the dish, 1 at the drooping edge
        run, edge = 0.07 + 0.235 * s, 0.192
        yy, zz = cy + 0.06 - min(run, edge), SZ + 0.0045 + 0.003 * math.sin(x * 9)
        if run > edge:
            t = run - edge
            a = min(t / 0.03, 1.0) * 1.28
            yy -= 0.024 * math.sin(a) + max(0.0, t - 0.03) * 0.30
            zz -= 0.024 * (1 - math.cos(a)) + max(0.0, t - 0.03) * 0.95
        return (x * 0.17 + 0.003 * math.sin(s * 7), yy - 0.008 * (x * 2) ** 2 * s, zz)
    pm = C.M("paper", ink=False, tone=(0.44, 0.34, 0.19))
    n1 = KP.sheet("Note", 1.0, 1.0, 30, 60, pm, note, thick=0.0012)
    n1.location = (cx - 0.005, 0, 0)

    def under(x, y):
        return (x * 0.165 + 0.02, cy - 0.052 + (y + 0.5) * 0.12, SZ + 0.002 + 0.001 * math.sin(y * 8))
    KP.sheet("NoteUnder", 1.0, 1.0, 16, 16, pm, under, thick=0.0012).location = (cx, 0, 0)
    # code marks on the drooping half: dots, ticks and bars, no letters
    r = C.rng(77)
    ink = C.M("dark", colour=(0.035, 0.022, 0.012))
    for j in range(6):
        u = -0.40
        while u < 0.36:
            s = 0.40 + j * 0.115
            kind, L = r.randint(0, 3), r.uniform(0.02, 0.07)
            if r.uniform(0, 1) < 0.85:
                a0, b0 = (u, 0.5 - s), (u + (L if kind != 1 else 0.008), 0.5 - s - (0.022 if kind == 2 else 0.0))
                q = []
                for t in np.linspace(0, 1, 4):
                    p = note(a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t)
                    q.append((p[0] + cx - 0.005, p[1] - 0.0012, p[2] + 0.0008))
                KP.wire("Code%d_%d" % (j, int(u * 1000)), q, 0.0009, ink)
            u += L + 0.03
    sa = KP.messenger_satchel("Satchel")
    sa.rotation_euler = (0, 0, math.radians(-90))
    sa.location = (RX - 0.07, 2.5, 0.92)
    for o in sa.children_recursive:
        for i, m in enumerate(o.data.materials if o.type == "MESH" else []):
            if m and m.name.startswith("tack"):
                o.data.materials[i] = C.M("worn_leather", tint=(0.42, 0.24, 0.12))
    pg = KD.peg("SatchelPeg", length=0.14)
    pg.location = (RX - 0.01, 2.5, 1.60)
    pg.rotation_euler = (0, 0, math.radians(-90))
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.area("CorrDim", (0.75, 1.2, 2.4), (1.0, 3.6, 0.9), 60.0, (1.0, 0.62, 0.34), (0.5, 0.5))
    C.fire_light("DoorCrack", (0.85, YE + 0.9, 1.3), 40.0, 0.1, (1.0, 0.55, 0.25))
    sc.area("WallDim", (0.4, -1.9, 2.3), (-0.1, 0.0, 1.0), 11.0, (1.0, 0.66, 0.4), (0.8, 0.4))
    sc.cam("table", CAM, TARGET, (cx, 0.03, SZ), 4.0)


sc.run("E13", "s_e13", EXPOSURE, build)
