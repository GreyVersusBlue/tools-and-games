"""S-F19: The Letter and the Medallion. Set: tower-room. Light: overcast. Lens: normal.
Across a plain desk at seated height: a folded letter with a plain red wax
blob in the centre, a silver medallion on a leather cord on the desk edge
nearer the camera, soft; the slit window with open shutters gives grey
light; maps pinned on the stone wall; an empty stool; a spare candle; a
woven mat on the stone floor."""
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

EXPOSURE = 0.6
T = Vector((3.3, 3.9, 0.0))
TH = 0.78
CAM = (3.25, 2.55, 1.12)
TARGET = (3.4, 5.0, 0.8)


def build():
    V2.install()
    TR.build(slit_open=True)
    tb = KD.table("Desk", L=1.4, W=0.8, H=TH, salt=1830)
    tb.location = T
    lt = KP.folded_letter("Letter", W=0.17, D=0.12, tone=(0.62, 0.53, 0.37), seal_col=(0.35, 0.03, 0.02), broken=False, salt=1831, seal_r=0.014)
    lt.location = (T.x, T.y, TH)
    lt.rotation_euler = (0, 0, math.radians(8))
    md = KP.silver_medallion("Medallion", ribbon=False)
    md.location = (T.x - 0.18, T.y - 0.24, TH + 0.002)
    KP.wire("MedalCord", [(T.x - 0.15, T.y - 0.22, TH + 0.004), (T.x - 0.02, T.y - 0.19, TH + 0.003), (T.x + 0.06, T.y - 0.25, TH + 0.003), (T.x - 0.05, T.y - 0.28, TH + 0.003)],
            0.0025, C.M("tack"))
    cd = KD.candle("Candle", h=0.16, holder="iron", lit=False, salt=1832)
    cd.location = (T.x + 0.45, T.y + 0.2, TH)
    st = KD.stool("Stool", salt=1833)
    st.location = (T.x + 0.95, T.y - 0.3, 0)
    for k in range(3):
        mp = sc.map_sheet("WallMap%d" % k, 0.42, 0.32, salt=1834 + k)
        mp.rotation_euler = (math.radians(90), 0, math.radians(3 * (k - 1)))
        mp.location = (1.6 + k * 0.55 - (0 if k < 2 else -1.2), TR.Y1 - 0.02, 1.55 + 0.1 * (k % 2))
    mat = C.box_mesh("Mat", (1.6, 1.0, 0.01), (T.x, T.y - 0.5, 0.005), C.M("straw", colour=(0.42, 0.36, 0.22)))
    C.light("overcast", sun_turn=0.0, photo=False)
    x0, x1, z0, z1 = TR.SLIT
    sc.area("SlitGrey", ((x0 + x1) / 2, TR.Y1 + 0.1, (z0 + z1) / 2), (T.x, T.y, TH), 90.0, (0.85, 0.9, 1.0), (0.3, 1.0))
    sc.area("Fill", (T.x, 1.0, 2.6), (T.x, T.y, TH), 15.0, (0.85, 0.88, 0.95), (1.5, 1.0))
    sc.room_haze(0.005, (0.85, 0.88, 0.92), 0.3, TR.X0, TR.X1, TR.Y0, TR.Y1, TR.H)
    sc.cam("normal", CAM, TARGET, (T.x, T.y, TH), 2.8)


sc.run("F19", "s_f19", EXPOSURE, build)
