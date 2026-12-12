"""S-C6: Behind the Tapestry. Set: steward-office. Light: night-torch. Lens: normal.

Camera standing in the dark office, looking west at the doorway whose
heavy woodland tapestry has been pulled aside and tied back. Through it,
the small stone room: an iron wall torch burning on the far wall, a plain
oak table with the delivered parchment and its broken wax seal, a candle
stub in a holder, two pewter cups, three stools set round the table as if
for three people, and a wall shelf of scroll tubes. The office floor
in front is plain boards in shadow.

    blender -b --factory-startup -P scripts/s_c6.py -- --preview
    blender -b --factory-startup -P scripts/s_c6.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_props as KP
import sc
from sets import steward_office as SO

EXPOSURE = 0.1
TX, TY, TH = -1.45, 1.95, 0.74                  # hidden-room table
CAM = (2.5, 1.45, 1.58)
TARGET = (-1.6, 2.2, 1.0)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    SO.build(tapestry="aside")
    tb = KD.table("HTable", L=1.2, W=0.7, H=TH, salt=320)
    tb.location = (TX, TY, 0)
    tb.rotation_euler = (0, 0, math.radians(90))
    lt = KP.folded_letter("Delivered", W=0.15, D=0.10, broken=True, salt=321, seal_col=(0.50, 0.035, 0.03))
    lt.location = (TX + 0.12, TY - 0.08, TH)
    lt.rotation_euler = (0, 0, math.radians(75))
    cd = KD.candle("CandleStub", h=0.06, holder="iron", lit=True, salt=322, glow=0.6)
    cd.location = (TX - 0.10, TY + 0.22, TH)
    for k, (dx, dy) in enumerate(((0.18, 0.22), (-0.15, -0.22))):
        cu = KP.pewter_cup("Cup%d" % k, salt=323 + k)
        cu.location = (TX + dx, TY + dy, TH)
    # three stools round the table
    for k, (x, y) in enumerate(((TX + 0.62, TY + 0.15), (TX - 0.05, TY - 0.62), (TX - 0.10, TY + 0.66))):
        st = KD.stool3("Stool%d" % k, salt=325 + k)
        st.location = (x, y, 0)
    # torch on the far (west) wall
    wt = KD.wall_torch("WallTorch", lit=True, salt=330)
    wt.location = (SO.HX0 + 0.0, 2.25, 1.45)
    wt.rotation_euler = (0, 0, math.radians(90))
    C.fire_light("TorchGlow", (SO.HX0 + 0.28, 2.25, 1.75), 80.0, 0.10, (1.0, 0.62, 0.34))
    C.fire_light("CandleGlow", (TX - 0.10, TY + 0.22, TH + 0.09), 5.0, 0.01, (1.0, 0.58, 0.26))
    # wall shelf of scroll tubes on the hidden room's north wall
    oak = C.M("oak", age="dark")
    C.box_mesh("HShelf", (1.2, 0.24, 0.04), (-1.5, SO.HY1 - 0.12, 1.55), oak)
    r = C.rng(331)
    for j in range(6):
        tbe = C.lathe("HTube%d" % j, [(0, 0), (0.03, 0), (0.03, 0.22), (0, 0.22)], 16,
                      C.M("tack", tint=(0.32, 0.20, 0.11)) if j % 2 else C.M("parchment", tone=(0.58, 0.48, 0.32)), True)
        tbe.rotation_euler = (math.pi / 2, 0, math.radians(r.uniform(-8, 8)))
        tbe.location = (-2.0 + j * 0.18, SO.HY1 - 0.01, 1.575)
    # torchlight spilling out through the doorway onto the gathered tapestry
    sc.area("DoorSpill", (1.3, 2.0, 1.4), (SO.X0 + 0.1, 2.9, 1.2), 12.0, (1.0, 0.62, 0.34), (0.5, 0.8))
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.room_haze(0.012, (0.9, 0.82, 0.72), 0.4, SO.HX0, SO.X0, SO.HY0, SO.HY1, SO.HH)
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - Vector((TX, TY, TH))).length, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("C6")
    C.write_log("s_c6")


main()
