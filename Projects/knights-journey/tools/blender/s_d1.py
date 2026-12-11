"""S-D1: Before Dawn in the Yard. Set: training-yard. Light: dawn. Lens: wide.

Camera low at the south-west of the ring, inside the fence, looking
north-east across the raked sand. A single track of hoofprints wanders
across the furrows from the stable door toward the camera. A horn lantern
glows amber on the near fence post; a saddle sits on the rail with a
folded blanket over it. The practice posts stand in their line, mist lies
low on the ground, and in the dark mouth of the stable door at the far
end stands the silhouette of a horse. The bottom strip is plain sand.

    blender -b --factory-startup -P scripts/s_d1.py -- --preview
    blender -b --factory-startup -P scripts/s_d1.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP
import sc
from sets import training_yard as TY

EXPOSURE = 0.4
CAM = (-9.4, -8.2, 1.25)
TARGET = (1.0, 12.0, 1.0)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    P = TY.build()
    # the lone track from the stable door, curving across the ring
    path = [(0.2, 8.8), (-0.8, 5.5), (-2.0, 2.0), (-3.6, -1.5), (-5.4, -4.4), (-7.0, -6.8)]
    sc.hoof_prints("Track", path, mat=C.M("packed_earth", scale=0.9, val=0.22), spacing=0.75, salt=410, z=0.004)
    # the lantern on the near fence post (the post at x -RX, y ~ -6.9)
    post = (-7.4, -5.5)
    oak = C.M("oak", age="worn", scale=1.4)
    C.box_mesh("LanternPost", (0.14, 0.14, 1.75), (post[0], post[1], 0.875), oak)
    C.box_mesh("LanternArm", (0.04, 0.30, 0.04), (post[0], post[1] - 0.15, 1.72), oak)
    post = (post[0], post[1] - 0.28)
    ln = KP.signal_lantern("Lantern")
    ln.location = (post[0], post[1], 1.36)
    C.fire_light("LanternGlow", (post[0], post[1], 1.52), 40.0, 0.05, (1.0, 0.58, 0.25))
    # saddle and folded blanket on the south rail
    sd = sc.saddle("Saddle", salt=411)
    # a saddle rack: one rail on two legs, beside the lantern post
    RX0, RY0 = -8.5, -3.7
    C.box_mesh("RackRail", (1.4, 0.08, 0.08), (RX0, RY0, 1.0), oak)
    for s_ in (-1, 1):
        C.box_mesh("RackLeg%d" % s_, (0.08, 0.5, 1.0), (RX0 + s_ * 0.6, RY0, 0.5), oak)
    sd.location = (RX0 + 0.25, RY0, 1.05)
    bl = KP.embroidered_saddle_blanket("Blanket")
    bl.location = (RX0 - 0.40, RY0, 1.04)
    bl.rotation_euler = (0, 0, 0)
    bl.scale = (0.7, 0.7, 0.7)
    # the horse in the stable door, a dark shape
    hs = KF.horse("Horse", coat="black", height=1.6, head_down=0.1)
    hs.location = (0.0, TY.STABLE_Y + 1.5, 0)
    hs.rotation_euler = (0, 0, math.radians(-12))
    C.fire_light("StableLamp", (1.6, TY.STABLE_Y + 2.9, 1.9), 60.0, 0.2, (1.0, 0.62, 0.32))
    cam = C.camera("wide", CAM, TARGET, focus=6.0, fstop=8.0)
    C.light("dawn", sun_turn=95.0, photo=False, elev=2.0)
    # low ground mist
    C.haze(0.035, (0.85, 0.85, 0.92), 0.2, box=((-60, -50, 0.0), (60, 50, 0.7)))
    C.haze(0.004, (0.85, 0.85, 0.92), 0.4, box=((-60, -50, 0.7), (60, 50, 40.0)))
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("D1")
    C.write_log("s_d1")


main()
