"""S-D8: The Steward's Window. Set: steward-office. Light: day. Lens: normal.

Camera seated-height behind the steward's oak desk, looking across it to
the open window in the north wall. On the desk: a leather-bound ledger
open on ruled lines of illegible scribble, a brass seal matrix beside a
stick of red wax, a goose quill in an inkpot, an iron candlestick. The
plain chair is pushed back at the left. Scroll shelves on the right wall.
Through the open shutters (no glass), the courtyard roofs and the far
curtain wall, small and bright. The near desk edge fills the bottom strip.

    blender -b --factory-startup -P scripts/s_d8.py -- --preview
    blender -b --factory-startup -P scripts/s_d8.py -- --final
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

EXPOSURE = 0.4
DX, DY, DH = 2.2, 2.35, 0.78                    # desk centre and height
CAM = (2.75, 0.55, 1.32)
TARGET = (1.85, 3.8, 0.95)


def desk():
    oak = C.M("oak", age="dark", scale=1.5)
    parts = [C.box_mesh("DeskTop", (1.6, 0.8, 0.07), (DX, DY, DH - 0.035), oak)]
    for sx in (-1, 1):
        parts.append(C.box_mesh("DeskSide%d" % sx, (0.07, 0.72, DH - 0.07), (DX + sx * 0.72, DY, (DH - 0.07) / 2), oak))
    parts.append(C.box_mesh("DeskBack", (1.4, 0.04, 0.5), (DX, DY + 0.34, DH - 0.32), oak))
    for p in parts:
        C.bevel(p, 0.006)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    SO.build(tapestry="hang")
    desk()
    lg = sc.open_ledger("Ledger", salt=310)
    lg.location = (DX + 0.05, DY - 0.08, DH)
    lg.rotation_euler = (0, 0, math.radians(-6))
    ss = KP.steward_seal_stamp("SealMatrix")
    ss.location = (DX + 0.45, DY - 0.12, DH)
    ss.rotation_euler = (0, 0, math.radians(200))
    wx = C.lathe("WaxStick", [(0, 0), (0.007, 0), (0.007, 0.12), (0.004, 0.125), (0, 0.126)], 12, C.M("wax"), True)
    wx.rotation_euler = (0, math.radians(90), math.radians(25))
    wx.location = (DX + 0.36, DY - 0.28, DH + 0.007)
    ik = KD.inkpot_quill("Ink", salt=311)
    ik.location = (DX - 0.42, DY + 0.12, DH)
    cs = KD.candle("Candlestick", h=0.18, holder="iron", lit=False, salt=312)
    cs.location = (DX - 0.62, DY + 0.22, DH)
    ch = sc.chair("Chair", salt=313)
    ch.location = (0.95, 3.15, 0)
    ch.rotation_euler = (0, 0, math.radians(150))
    # a wall shelf of rolled scrolls on the north wall, left of the window
    oak = C.M("oak", age="dark")
    r = C.rng(314)
    for k, z in enumerate((1.55, 1.95)):
        C.box_mesh("WallShelf%d" % k, (1.1, 0.26, 0.04), (0.95, SO.Y1 - 0.13, z), oak)
        for j in range(r.randint(5, 7)):
            rl = C.lathe("WRoll%d_%d" % (k, j), [(0, 0), (0.024, 0), (0.024, 0.24), (0, 0.24)], 16,
                         C.M("parchment", tone=r.choice([(0.62, 0.52, 0.34), (0.55, 0.46, 0.30), (0.68, 0.58, 0.40)])), True)
            rl.rotation_euler = (math.pi / 2, 0, math.radians(r.uniform(-10, 10)))
            rl.location = (0.5 + j * 0.15, SO.Y1 - 0.02, z + 0.044)
    C.light("day", sun_turn=200.0, photo=False, elev=34.0)       # sun high in the south: the north window shows lit roofs
    w0, w1, z0, z1 = SO.WIN
    sc.area("WindowSky", ((w0 + w1) / 2, SO.Y1 + 0.1, (z0 + z1) / 2), (DX, DY - 0.6, 0.6), 160.0, (0.85, 0.92, 1.0),
            (w1 - w0, z1 - z0))
    sc.room_haze(0.006, (0.9, 0.9, 0.88), 0.3, SO.X0, SO.X1, SO.Y0, SO.Y1, SO.H)
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - Vector((DX, DY, DH))).length, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("D8")
    C.write_log("s_d8")


main()
