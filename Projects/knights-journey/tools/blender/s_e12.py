"""S-E12: The Captain's Room. Set: tower-room. Light: overcast. Lens: wide.
From the stair arch across the high stone room in cool grey light from a
tall window slit: a large oak table with a hand-drawn map and the boy's
coded notes, a candle burned to a stub, the captain's open helm, two
stools facing each other across it, cloaks hanging on pegs."""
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

EXPOSURE = 1.6
T = Vector((3.2, 2.9, 0.0))
TH = 0.8
CAM = (0.55, 0.45, 1.7)
TARGET = (4.0, 4.0, 0.85)


def build():
    V2.install()
    TR.build(slit_open=True)
    # a second, taller slit in the east wall
    tb = KD.table("Table", L=2.0, W=1.1, H=TH, salt=990)
    tb.location = T
    mp = sc.map_sheet("Map", 0.9, 0.6, salt=991)
    mp.location = (T.x - 0.2, T.y, TH + 0.001)
    mp.rotation_euler = (0, 0, math.radians(6))
    nt = sc.map_sheet("Notes", 0.2, 0.28, salt=992, tone=(0.66, 0.58, 0.42))
    nt.location = (T.x + 0.5, T.y - 0.22, TH + 0.002)
    nt.rotation_euler = (0, 0, math.radians(-20))
    cj = KP.coded_journal("CodedJournal")
    cj.location = (T.x + 0.62, T.y + 0.08, TH)
    cj.rotation_euler = (0, 0, math.radians(30))
    cd = KD.candle("Stub", h=0.03, holder="iron", lit=False, salt=993)
    cd.location = (T.x + 0.2, T.y + 0.35, TH)
    hm = sc.nasal_helm("Helm", salt=994)
    hm.location = (T.x - 0.75, T.y + 0.3, TH)
    hm.rotation_euler = (0, 0, math.radians(140))
    for k, s in enumerate((-1, 1)):
        st = KD.stool("Stool%d" % k, salt=995 + k)
        st.location = (T.x + s * 1.3, T.y - 0.05, 0)
    for k in range(3):
        sc.cloak_on_peg("Cloak%d" % k, (0.9 + k * 0.7, TR.Y1 - 0.05, 1.8), colour=((0.12, 0.10, 0.08), (0.10, 0.12, 0.09), (0.14, 0.09, 0.07))[k],
                        salt=997 + k)
    C.light("overcast", sun_turn=0.0, photo=False)
    x0, x1, z0, z1 = TR.SLIT
    sc.area("SlitN", ((x0 + x1) / 2, TR.Y1 + 0.1, (z0 + z1) / 2), (T.x, T.y, TH), 60.0, (0.85, 0.9, 1.0), (0.3, 1.0))
    sc.area("SlitEL", (TR.X1 - 0.03, 2.6, 1.9), (T.x, T.y, TH), 40.0, (0.85, 0.9, 1.0), (0.18, 1.3), seen=True)
    sc.room_haze(0.006, (0.85, 0.88, 0.92), 0.3, TR.X0, TR.X1, TR.Y0, TR.Y1, TR.H)
    sc.cam("wide", CAM, TARGET, T + Vector((0, 0, TH)), 5.6)


sc.run("E12", "s_e12", EXPOSURE, build)
