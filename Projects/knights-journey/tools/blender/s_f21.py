"""S-F21: Messages in the Tower. Set: tower-room. Light: dusk. Lens: long.
From the far side of the half-dark tower room: a wooden table with a wall
of pigeonholes full of rolled messages in sharp focus against the deep
blue of the slit window; a sealed message on the table; an unlit lantern
beside a flint; a distant lamp at a gate; straw; a stool; a messenger bag
on a hook."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_models as KM
import kit_v2 as V2
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import tower_room as TR

EXPOSURE = 1.1
T = Vector((2.9, 4.15, 0.0))
TH = 0.78
CAM = (3.05, 0.45, 1.1)
TARGET = (3.05, 5.0, 1.05)


def build():
    V2.install()
    TR.build(slit_open=True)
    tb = KD.table("Table", L=1.6, W=0.7, H=TH, salt=1850)
    tb.location = T
    ph = KD.pigeonholes("Pigeonholes", cols=6, rows=4, cell=0.17, depth=0.3, salt=1851, fill=0.85)
    ph.location = (2.6, TR.Y1 - 0.17, TH + 0.02)
    lt = KP.folded_letter("Sealed", W=0.15, D=0.1, tone=(0.6, 0.52, 0.36), seal_col=(0.32, 0.03, 0.02), broken=False, salt=1852)
    lt.location = (T.x + 0.1, T.y - 0.18, TH)
    lt.rotation_euler = (0, 0, math.radians(-12))
    ln = KP.signal_lantern("Lantern")
    ln.location = (T.x + 0.55, T.y - 0.05, TH)
    for o in [ln] + list(ln.children_recursive):
        if o.type == "MESH":
            for i, m in enumerate(o.data.materials):
                if m and m.node_tree and any(n.type == "EMISSION" for n in m.node_tree.nodes):
                    o.data.materials[i] = C.M("bone")
        if o.type == "LIGHT":
            o.hide_render = True
    C.box_mesh("Flint", (0.045, 0.03, 0.02), (T.x + 0.38, T.y - 0.15, TH + 0.01), C.M("limestone", scale=0.05, val=0.25))
    KP.displace(bpy.data.objects["Flint"], 0.004, 0.01, salt=1853)
    st = KD.stool("Stool", salt=1854)
    st.location = (T.x - 0.95, T.y - 0.5, 0)
    KD.hay_scatter("Straw", (3.0, 2.5, 0), 2.0, 900, mat=C.M("straw"), salt=1855, floor=0.0, stretch=(1.0, 1.0), thick=0.0012)
    hk = KD.peg("BagHook", length=0.1)
    hk.location = (4.35, TR.Y1 - 0.02, 1.6)
    hk.rotation_euler = (math.radians(90), 0, 0)
    bg = KP.worn_travel_bag("Bag") if hasattr(KP, "worn_travel_bag") else None
    if bg:
        bg.location = (4.35, TR.Y1 - 0.15, 1.15)
    # a distant lamp at a gate seen through the slit
    C.lathe("GateLamp", [(0, 0), (0.02, 0.0), (0.02, 0.04), (0, 0.04)], 12, C.M("flame", colour=(1.0, 0.6, 0.25), strength=8.0), True).location = (3.68, TR.Y1 + 2.9, 1.88)
    C.box_mesh("DuskBack", (3.0, 0.05, 3.0), (3.5, TR.Y1 + 3.0, 1.8), sc.glow_mat((0.05, 0.075, 0.19), 0.7))
    C.box_mesh("FarWall", (3.0, 0.05, 1.0), (3.5, TR.Y1 + 2.97, 1.5), C.M("dark", colour=(0.01, 0.012, 0.02)))
    C.light("dusk", sun_turn=0.0, photo=False)
    x0, x1, z0, z1 = TR.SLIT
    sc.area("SlitBlue", ((x0 + x1) / 2, TR.Y1 + 0.1, (z0 + z1) / 2), (T.x, T.y, TH), 30.0, (0.45, 0.55, 0.95), (0.3, 1.0))
    sc.area("RoomBlue", (3.0, 2.5, 2.9), (2.8, 4.8, 1.0), 45.0, (0.5, 0.58, 0.9), (3.0, 2.0))
    sc.room_haze(0.004, (0.55, 0.6, 0.85), 0.3, TR.X0, TR.X1, TR.Y0, TR.Y1, TR.H)
    sc.cam("long", CAM, TARGET, (3.0, TR.Y1 - 0.17, 1.3), 5.6)


sc.run("F21", "s_f21", EXPOSURE, build)
