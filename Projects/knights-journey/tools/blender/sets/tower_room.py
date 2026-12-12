"""Set: the tower room (from S-D10). Stone room x 0..6, y 0..5, ceiling 3.0,
beams; a window slit in the north wall at x 3.4..3.62, z 1.3..2.3 with its
shutter; walls 0.8 thick."""
import math

import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

X0, X1, Y0, Y1, H = 0.0, 6.0, 0.0, 5.0, 3.0
SLIT = (3.4, 3.62, 1.3, 2.3)


def build(slit_open=True):
    stone = C.M("limestone", scale=0.45, val=0.85)
    x0, x1, z0, z1 = SLIT
    KA.room(X0, X1, Y0, Y1, H, stone, C.M("flagstone", scale=0.5, val=0.8), C.M("planks", kind="old", scale=0.5, val=0.5),
            window=("N", x0, z0, x1, z1), thick=0.8)
    oak = C.M("oak", age="dark")
    for k in range(4):
        C.box_mesh("Beam%d" % k, (0.22, Y1, 0.24), (0.8 + k * 1.5, Y1 / 2, H - 0.12), oak)
    sh = KD.shutter("SlitShutter", x1 - x0, z1 - z0)
    sh.location = (x1, Y1 - 0.03, z0)
    sh.rotation_euler = (0, 0, math.radians(-120) if slit_open else 0.0)
