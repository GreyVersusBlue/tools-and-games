"""S-E10: The Map on the Desk. Set: steward-office. Light: late. Lens: normal.
From visitor-chair height across the steward's desk in warm late sun: a
large hand-drawn map spread out, weighed down by the inkpot and the brass
seal; a stack of huge leather-bound ledgers with brass corners; sticks of
red wax; a bundle of scrolls tied with ribbon; the chair pushed back;
scroll shelves; open shutters letting amber light across the wood."""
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

EXPOSURE = 0.55
DX, DY, DH = 2.2, 2.35, 0.78
CAM = (2.55, 0.75, 1.12)
TARGET = (2.05, 3.4, 0.92)


def build():
    V2.install()
    SO.build(tapestry="hang")
    sc.office_desk(DX, DY, DH)
    mp = sc.map_sheet("Map", 0.95, 0.62, salt=960, tone=(0.60, 0.50, 0.33))
    mp.location = (DX - 0.05, DY - 0.05, DH + 0.001)
    mp.rotation_euler = (0, 0, math.radians(-4))
    ik = KD.inkpot_quill("Ink", salt=961)
    ik.location = (DX - 0.47, DY + 0.2, DH)
    ss = KP.steward_seal_stamp("SealMatrix")
    ss.location = (DX + 0.36, DY - 0.28, DH)
    ss.rotation_euler = (0, 0, math.radians(160))
    for k in range(2):
        wx = C.lathe("WaxStick%d" % k, [(0, 0), (0.007, 0), (0.007, 0.12), (0.004, 0.125), (0, 0.126)], 12, C.M("wax"), True)
        wx.rotation_euler = (0, math.radians(90), math.radians(20 + k * 12))
        wx.location = (DX + 0.12 + k * 0.03, DY - 0.33, DH + 0.007)
    # stack of three huge ledgers at the right end
    z = DH
    for k in range(3):
        bk = KP.book("Ledger%d" % k, W=0.32, H=0.42, T=0.07, cover=C.M("tack", tint=(0.52 - 0.05 * k, 0.27, 0.13)), bands=4, corners=C.M("brass"), board=0.008, salt=962 + k)
        bk.location = (DX + 0.6, DY + 0.15, z)
        bk.rotation_euler = (0, 0, math.radians(90 + k * 6 - 6))
        z += 0.072
    # trade-agreement scrolls tied with ribbon
    for k in range(3):
        sr = KP.rolled_scroll("TradeScroll%d" % k, L=0.24, turns=5.0, tie="ribbon", tie_col=(0.35, 0.05, 0.04), salt=966 + k)
        sr.location = (DX - 0.62 + k * 0.03, DY - 0.28 + k * 0.045, DH + (0.03 if k == 2 else 0.0))
        sr.rotation_euler = (0, 0, math.radians(70 + k * 5))
    ch = sc.chair("Chair", salt=969)
    ch.location = (DX + 0.1, DY + 0.95, 0)
    ch.rotation_euler = (0, 0, math.radians(195))
    sc.scroll_shelf("WallShelf0", 0.4, SO.Y1, 1.55, salt=970)
    sc.scroll_shelf("WallShelf1", 0.4, SO.Y1, 1.95, salt=971)
    C.light("late", sun_turn=305.0, photo=False, elev=12.0)
    w0, w1, z0, z1 = SO.WIN
    sc.area("WindowSky", ((w0 + w1) / 2, SO.Y1 + 0.1, (z0 + z1) / 2), (DX, DY - 0.6, 0.6), 60.0, (1.0, 0.78, 0.55), (w1 - w0, z1 - z0))
    sc.room_haze(0.008, (1.0, 0.85, 0.65), 0.4, SO.X0, SO.X1, SO.Y0, SO.Y1, SO.H)
    sc.cam("normal", CAM, TARGET, (DX, DY - 0.1, DH), 4.0)


sc.run("E10", "s_e10", EXPOSURE, build)
