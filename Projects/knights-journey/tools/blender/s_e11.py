"""S-E11: A Night in the Library. Set: library. Light: dusk. Lens: normal.
Across a small stone library reading desk toward a deep unglazed arched
window with open shutters, blue dusk outside: a heavy bound manuscript
open on the slanted desk, a lit candle in a pewter holder, the wax tablet
and stylus, a rolled hand-sketched castle plan, a stool pushed back; on
the shelves, hand-copied books in leather with one gap."""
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
from sets import new_b4 as N

EXPOSURE = 0.9
DESK = Vector((3.0, 3.55, 0.0))
CAM = (2.05, 0.95, 1.62)
TARGET = (3.75, 4.6, 1.02)


def build():
    V2.install()
    P = N.library()
    dk = N.reading_desk("Desk", (DESK.x, DESK.y))
    bpy.context.view_layer.update()
    # the open manuscript on the slope (top tilted 18 deg about X, at z 1.02)
    tilt = math.radians(18)
    lg = sc.open_ledger("Manuscript", salt=980)
    lg.rotation_euler = (tilt, 0, 0)
    lg.location = (DESK.x, DESK.y - 0.02, 1.045)
    V2.woods(-30, 45, 38, 70, 46, (8, 13), 985)
    # a plain side table with the candle, the tablet and the rolled plan
    tb = KD.table("SideTable", L=0.9, W=0.55, H=0.78, salt=981)
    tb.location = (DESK.x + 0.72, DESK.y - 0.45, 0)
    cd = KD.candle("Candle", h=0.14, holder="pewter", lit=True, salt=982, glow=1.6)
    cd.location = (DESK.x + 0.52, DESK.y - 0.38, 0.78)
    wt = KP.wax_schedule_tablet("WaxTablet")
    wt.location = (DESK.x + 0.72, DESK.y - 0.58, 0.78)
    wt.rotation_euler = (0, 0, math.radians(-15))
    wt.scale = (0.8, 0.8, 0.8)
    pl = KP.rolled_scroll("CastlePlan", L=0.36, turns=6.0, tie="cord", salt=983)
    pl.location = (DESK.x + 0.95, DESK.y - 0.40, 0.78)
    pl.rotation_euler = (0, 0, math.radians(80))
    st = KD.stool("Stool", salt=984)
    st.location = (DESK.x - 0.6, DESK.y - 0.55, 0)
    st.rotation_euler = (0, 0, 0.4)
    C.light("dusk", sun_turn=20.0, photo=False)
    sc.cloudy_sky((0.50, 0.30, 0.26), (0.025, 0.045, 0.14), (0.10, 0.11, 0.19), cover=0.45, scale=2.2, seed=3.0, top=0.45)
    sc.area("CandleSpill", (DESK.x + 0.4, DESK.y - 0.9, 1.3), (P["X1"] - 0.3, P["Y1"] / 2, 1.3), 12.0, (1.0, 0.62, 0.32), (0.4, 0.4))
    w0, w1, z0, z1 = P["win"]
    sc.area("DuskWin", ((w0 + w1) / 2, P["Y1"] + 0.3, (z0 + z1) / 2), (DESK.x, DESK.y, 0.8), 30.0, (0.55, 0.65, 1.0), (w1 - w0, z1 - z0))
    sc.room_haze(0.006, (0.8, 0.8, 0.85), 0.4, 0, P["X1"], 0, P["Y1"], P["H"])
    sc.cam("normal", CAM, TARGET, (DESK.x, DESK.y, 1.05), 3.2)


sc.run("E11", "s_e11", EXPOSURE, build)
