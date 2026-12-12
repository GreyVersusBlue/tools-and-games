"""S-F16: The Silver Balance. Set: steward-office. Light: day. Lens: table.
At desk level: a small silver balance with level pans in sharp focus on a
bare oak desk in clean morning sun, a clay wine jug and a pewter cup soft
beside it; a bright rectangle of window light across the wood; a rolled
scroll tied with ribbon; a quill stand; shelves of scrolls soft behind."""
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

EXPOSURE = -0.4
DX, DY, DH = 2.2, 2.35, 0.78
B = Vector((DX + 0.05, DY + 0.05, DH))
CAM = (DX + 0.75, DY - 0.62, DH + 0.16)
TARGET = (DX - 0.5, DY + 0.55, DH + 0.1)


def build():
    V2.install()
    SO.build(tapestry="hang")
    sc.office_desk(DX, DY, DH)
    sb = KP.silver_scales("Scales")
    sb.location = B
    sb.rotation_euler = (0, 0, math.atan2(TARGET[1] - CAM[1], TARGET[0] - CAM[0]) - math.radians(78))
    jg = KD.clay_jug("Jug", h=0.24, salt=1800)
    jg.location = (DX - 0.35, DY + 0.22, DH)
    stp = C.lathe("Stopper", [(0, 0), (0.026, 0), (0.03, 0.03), (0, 0.035)], 14, C.M("cork") if "cork" in C.__dict__.get("_MAT_FNS", {}) else C.M("oak", age="worn"), True)
    stp.location = (DX - 0.35, DY + 0.22, DH + 0.235)
    cp = KP.pewter_cup("Cup")
    cp.location = (DX - 0.18, DY + 0.35, DH)
    sr = KP.rolled_scroll("Scroll", L=0.26, turns=5.0, tie="ribbon", tie_col=(0.35, 0.05, 0.04), salt=1801)
    sr.location = (DX + 0.25, DY + 0.25, DH + 0.015)
    sr.rotation_euler = (0, 0, math.radians(70))
    qs = KD.inkpot_quill("QuillStand", salt=1802)
    qs.location = (DX - 0.55, DY - 0.05, DH)
    for k in range(3):
        sc.scroll_shelf("Shelf%d" % k, DX - 1.0, SO.Y1, 1.0 + 0.4 * k, n=7, salt=1803 + k, w=1.6)
    C.light("day", sun_turn=20.0, photo=False, elev=34.0)
    w0, w1, z0, z1 = SO.WIN
    sc.spot("SunRect", ((w0 + w1) / 2 + 0.6, SO.Y1 + 2.5, 3.4), (DX + 0.05, DY + 0.05, DH), 2600.0, (1.0, 0.95, 0.86), angle=14.0, blend=0.05, soft=0.02)
    sc.area("WindowSky", ((w0 + w1) / 2, SO.Y1 + 0.1, (z0 + z1) / 2), (DX, DY - 0.6, 0.6), 120.0, (0.85, 0.92, 1.0), (w1 - w0, z1 - z0))
    sc.cam("table", CAM, TARGET, B + Vector((0, 0, 0.12)), 2.8)


sc.run("F16", "s_f16", EXPOSURE, build)
