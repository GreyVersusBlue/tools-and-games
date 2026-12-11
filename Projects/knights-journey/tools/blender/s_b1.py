"""S-B1: The Snapped Rope. Set: courtyard. Light: late. Lens: normal.

Camera low, near the cobbles at the north end of the yard, looking back
toward the gate. A snapped hemp lead rope lies in a loose curl in the near
middle ground, frayed end toward the camera, sharp. Far down the yard,
blurred against the bright gate arch, the stallion is only a dark shape
beside a merchant's canvas-covered wagon. A tipped bucket has spilled
water across the stones, hay is scattered, a pitchfork lies dropped
against the gatehouse wall. Nobody is in the frame.

    blender -b --factory-startup -P scripts/s_b1.py -- --preview
    blender -b --factory-startup -P scripts/s_b1.py -- --final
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
from sets import courtyard as CY

SUN_TURN = -177.5     # low evening sun straight beyond the gate: its light comes down the passage in one long
                      # gold stripe across the dark yard, rims the horse and catches the rope; the rest is shadow
CAM = (0.55, 15.9, 0.24)
TARGET = (0.0, 0.0, 1.05)
ROPE_AT = (0.72, 14.05)


def dress(P, cam):
    CY.gate_leaves(68.0)
    # the snapped rope, frayed end toward the camera
    rp = KP.broken_lead_rope("LeadRope", layout="loose", colour=(0.60, 0.50, 0.33))
    rp.location = (ROPE_AT[0], ROPE_AT[1], 0.0)
    rp.rotation_euler = (0, 0, math.radians(180 + 22))
    # tipped bucket and its spill
    bk = KD.bucket("Bucket", salt=31, tipped=True)
    bk.location = (-1.3, 11.9, 0.16)
    bk.rotation_euler = (0, math.radians(90), math.radians(35))
    KD.puddle("Spill", 0.75, salt=32, stretch=(1.5, 0.8)).location = (-0.2, 11.7, 0.01)
    # scattered hay across the yard
    for i, (cx, cy, rad, n) in enumerate(((-1.6, 10.2, 1.1, 4000), (-0.4, 8.6, 0.8, 2500), (1.8, 9.6, 0.9, 2500),
                                          (2.6, 6.6, 1.2, 3000), (-2.6, 7.0, 0.9, 2000), (0.6, 12.8, 0.5, 900))):
        KD.hay_scatter("YardHay%d" % i, (cx, cy, 0), rad, n, salt=33 + i, floor=0.012, thick=0.0018, heap=0.04)
    r = C.rng(35)
    KD.wisps("Wisps", [(r.uniform(-4, 4), r.uniform(3.0, 14.0)) for _ in range(30)], salt=36, floor=0.012)
    # pitchfork dropped against the gatehouse wall
    pf = KD.pitchfork("Fork")
    pf.location = (-4.6, 0.25, 0.0)
    pf.rotation_euler = (0, math.radians(-64), math.radians(-12))
    # the merchant's wagon at the gate
    wg = KD.wagon("Wagon", salt=37)
    wg.location = (4.6, 3.4, 0)
    wg.rotation_euler = (0, 0, math.radians(200))
    # the stallion: a dark shape against the arch, far off
    hs = KF.horse("Stallion", coat="black", height=1.6, head_down=0.25)
    hs.location = (-0.3, -3.6, 0)          # in the gate passage, against the light
    hs.rotation_euler = (0, 0, math.radians(-160))
    # a barrel and sacks fallen by the wagon
    b = KD.barrel("Barrel", salt=38)
    b.location = (2.6, 5.2, 0.29)
    b.rotation_euler = (math.radians(90), 0, math.radians(30))
    for i in range(2):
        s = KD.sack("Sack%d" % i, salt=39 + i)
        s.location = (6.2 + i * 0.6, 6.0 - i * 0.3, 0)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=-1.2)   # the gate light is the key; hold it below white
    P = CY.build(fine=(-3.0, 3.5, 10.5, 16.5))
    cam = C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - Vector((ROPE_AT[0], ROPE_AT[1], 0.0))).length,
                   fstop=2.4)
    dress(P, cam)
    C.light("late", sun_turn=SUN_TURN)
    C.haze(0.0018, (0.95, 0.80, 0.62), 0.6, box=((-20, -30, 0), (20, 36, 30)))
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("B1")
    C.write_log("s_b1")


main()
