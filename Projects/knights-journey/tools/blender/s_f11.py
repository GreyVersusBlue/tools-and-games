"""S-F11: The Buried Desk. Set: steward-office. Light: night-torch. Lens: normal.
From the corner of the desk at seat height: a desk buried under heaps of
scrolls, loose parchment sheets and open ledgers, a sagging tallow candle
at the back lighting it all low from behind; scroll tubes spilled on the
floor, a quill in a dried inkpot, a wax stick and an unstamped seal blob,
a stool pushed back, a counting board with beads; shelves tumbling in the
dark behind."""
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
from sets import steward_office as SO

EXPOSURE = 1.0
DX, DY, DH = 2.2, 2.35, 0.78
CAM = (1.05, 1.35, 1.12)
TARGET = (2.6, 2.75, 0.85)


def build():
    V2.install()
    SO.build(tapestry="hang")
    sc.office_desk(DX, DY, DH)
    r = C.rng(1600)
    for k in range(14):
        sh = KD.parchment_sheet("Sheet%d" % k, w=0.22, d=0.16, ink=True, salt=1601 + k)
        sh.location = (DX + r.uniform(-0.6, 0.6), DY + r.uniform(-0.3, 0.25), DH + 0.003 * (k % 5))
        sh.rotation_euler = (0, 0, r.uniform(-0.6, 0.6))
    for k in range(2):
        lg = sc.open_ledger("Ledger%d" % k, salt=1620 + k)
        lg.location = (DX - 0.35 + k * 0.6, DY - 0.08 + k * 0.1, DH + 0.016)
        lg.rotation_euler = (0, 0, math.radians(-12 + k * 20))
    for k in range(9):
        sr = KP.rolled_scroll("Scroll%d" % k, L=0.24 + 0.04 * (k % 3), turns=5.0, tie="cord", salt=1630 + k)
        sr.location = (DX - 0.65 + r.uniform(0, 1.3), DY + 0.15 + r.uniform(0, 0.2), DH + 0.004 + 0.012 * (k % 3))
        sr.rotation_euler = (0, 0, r.uniform(-1.0, 1.0))
    for k in range(5):
        sr = KP.rolled_scroll("FloorScroll%d" % k, L=0.28, turns=5.0, tie="cord", salt=1640 + k)
        sr.location = (DX - 0.9 + r.uniform(0, 1.6), DY - 0.75 + r.uniform(-0.2, 0.2), 0.0)
        sr.rotation_euler = (0, 0, r.uniform(0, 3.1))
    ik = KD.inkpot_quill("Ink", salt=1650)
    ik.location = (DX + 0.55, DY - 0.25, DH)
    wx = C.lathe("WaxStick", [(0, 0), (0.007, 0), (0.007, 0.12), (0.004, 0.125), (0, 0.126)], 12, C.M("wax"), True)
    wx.rotation_euler = (0, math.radians(90), math.radians(30))
    wx.location = (DX + 0.3, DY - 0.32, DH + 0.012)
    KP.wax_blob("Blob", r=0.012).location = (DX + 0.42, DY - 0.33, DH + 0.004)
    cd = KD.candle("Candle", h=0.05, r=0.02, holder="iron", lit=True, salt=1651, glow=4.0)
    cd.location = (DX + 0.25, DY + 0.3, DH)
    # counting board with beads on rods
    C.box_mesh("CountBoard", (0.32, 0.2, 0.02), (DX - 0.62, DY - 0.08, DH + 0.01), C.M("oak", age="worn", scale=3.0))
    for j in range(4):
        KP.wire("Rod%d" % j, [(DX - 0.77, DY - 0.15 + j * 0.045, DH + 0.03), (DX - 0.47, DY - 0.15 + j * 0.045, DH + 0.03)], 0.002, C.M("iron"))
        for b in range(5):
            bd = C.lathe("Bead%d_%d" % (j, b), [(0, 0), (0.008, 0.002), (0.008, 0.012), (0, 0.014)], 12, C.M("bone"), True)
            bd.rotation_euler = (0, math.pi / 2, 0)
            bd.location = (DX - 0.74 + b * 0.02 + (0.12 if b > j else 0), DY - 0.15 + j * 0.045, DH + 0.03)
    st = KD.stool("Stool", salt=1652)
    st.location = (DX + 0.95, DY - 0.5, 0)
    st.rotation_euler = (math.radians(3), 0, 0.5)
    sc.scroll_shelf("WallShelf0", 0.4, SO.Y1, 1.55, n=8, salt=1653)
    sc.scroll_shelf("WallShelf1", 0.4, SO.Y1, 1.95, n=8, salt=1654)
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.area("CandleWarm", (DX + 0.25, DY + 0.45, DH + 0.3), (DX - 0.2, DY - 0.2, DH), 6.0, (1.0, 0.55, 0.25), (0.25, 0.25))
    sc.room_haze(0.008, (0.95, 0.82, 0.65), 0.4, SO.X0, SO.X1, SO.Y0, SO.Y1, SO.H)
    sc.cam("normal", CAM, TARGET, (DX, DY, DH), 3.2)


sc.run("F11", "s_f11", EXPOSURE, build)
