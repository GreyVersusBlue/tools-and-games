"""S-D10: The Hidden Planning Room. Set: tower-room. Light: night-torch. Lens: normal.

A round-feeling stone room high in a tower (square plan x 0..6, y 0..5,
ceiling 3.0), lit by two iron wall torches and a candelabra of beeswax
candles. Two long wooden tables stand end to end, covered in hand-drawn
maps: faint brown rivers, rows of little hill humps, small squares, all
marks and no writing; river stones and an iron key hold the corners down.
The guard captain's plain open helm sits on a stool by the table. Leather
cloaks hang on pegs; a narrow window slit has its shutter open onto the
night. The room feels just left.

    blender -b --factory-startup -P scripts/s_d10.py -- --preview
    blender -b --factory-startup -P scripts/s_d10.py -- --final
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_props as KP
import sc

EXPOSURE = -0.2
X0, X1, Y0, Y1, H = 0.0, 6.0, 0.0, 5.0, 3.0
TY, TH = 2.6, 0.78
CAM = (5.55, 0.45, 1.48)
TARGET = (2.3, 3.8, 0.80)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    stone = C.M("limestone", scale=0.45, val=0.85)
    KA.room(X0, X1, Y0, Y1, H, stone, C.M("flagstone", scale=0.5, val=0.8), C.M("planks", kind="old", scale=0.5, val=0.5),
            window=("N", 3.4, 1.3, 3.62, 2.3), thick=0.8)
    oak = C.M("oak", age="dark")
    for k in range(4):
        C.box_mesh("Beam%d" % k, (0.22, Y1, 0.24), (0.8 + k * 1.5, Y1 / 2, H - 0.12), oak)
    sh = KD.shutter("SlitShutter", 0.22, 1.0)
    sh.location = (3.62, Y1 - 0.03, 1.3)
    sh.rotation_euler = (0, 0, math.radians(-120))
    # the two tables end to end along X, covered in maps
    r = C.rng(640)
    for k, x in enumerate((2.1, 3.95)):
        tb = KD.table("MapTable%d" % k, L=1.8, W=0.9, H=TH, salt=641 + k)
        tb.location = (x, TY, 0)
        for j in range(3):
            mp = sc.map_sheet("Map%d_%d" % (k, j), 0.62 + r.uniform(-0.08, 0.08), 0.46 + r.uniform(-0.06, 0.06), salt=650 + k * 3 + j,
                              tone=r.choice([(0.58, 0.47, 0.30), (0.52, 0.42, 0.27), (0.62, 0.52, 0.34)]))
            mp.location = (x - 0.55 + j * 0.56 + r.uniform(-0.04, 0.04), TY + r.uniform(-0.12, 0.12), TH + 0.001 + j * 0.0015)
            mp.rotation_euler = (0, 0, math.radians(r.uniform(-12, 12)))
            # stones on two corners of each sheet
            for c in range(2):
                pb = KP.pebble("Stone%d_%d_%d" % (k, j, c), size=0.035, salt=660 + k * 9 + j * 3 + c)
                pb.location = (mp.location.x + (0.28 if c else -0.28), mp.location.y + (0.2 if c else -0.2), TH + 0.012)
    ky = sc.iron_key("Key", salt=670)
    ky.location = (3.62, TY - 0.24, TH + 0.004)
    ky.rotation_euler = (0, 0, math.radians(30))
    # the helm on a stool, near the camera end
    st = KD.stool3("HelmStool", salt=671)
    st.location = (3.2, TY - 0.85, 0)
    hm = sc.nasal_helm("CaptainHelm", salt=672)
    hm.location = (3.2, TY - 0.85, 0.45)
    hm.rotation_euler = (0, 0, math.radians(-30))
    sc.sit_on(hm, 0.45 + 0.0)
    # candelabra: an iron stem with five candles, on the far table
    iron = C.M("iron")
    cx, cy = 4.2, TY + 0.18
    KP.wire("CandStem", [(cx, cy, TH), (cx, cy, TH + 0.42)], 0.012, iron)
    C.lathe("CandFoot", [(0, 0), (0.09, 0), (0.07, 0.02), (0.015, 0.04), (0, 0.04)], 24, iron).location = (cx, cy, TH)
    for k in range(5):
        a = k / 5 * 2 * math.pi
        px, py = cx + 0.14 * math.cos(a), cy + 0.14 * math.sin(a)
        KP.wire("CandArm%d" % k, [(cx, cy, TH + 0.36), (px, py, TH + 0.40)], 0.006, iron)
        cd = KD.candle("Cand%d" % k, h=0.12, r=0.011, holder=None, lit=True, salt=673 + k)
        cd.location = (px, py, TH + 0.40)
    C.fire_light("CandGlow", (cx, cy, TH + 0.6), 25.0, 0.15, (1.0, 0.62, 0.30))
    # two wall torches
    for k, (x, y, rz) in enumerate(((X0, 1.4, 90), (X1, 3.6, -90))):
        wt = KD.wall_torch("Torch%d" % k, lit=True, salt=680 + k)
        wt.location = (x, y, 1.75)
        wt.rotation_euler = (0, 0, math.radians(rz))
        C.fire_light("TorchGlow%d" % k, (x + (0.3 if x == X0 else -0.3), y, 2.05), 70.0, 0.08, (1.0, 0.62, 0.36))
    # leather cloaks on pegs on the north wall
    for k, x in enumerate((1.2, 1.75, 2.4)):
        pg = KD.peg("CloakPeg%d" % k)
        pg.location = (x, Y1 - 0.02, 1.85)
        pg.rotation_euler = (0, 0, math.radians(180))
        sc.cloak_on_peg("Cloak%d" % k, (x, Y1 - 0.10, 1.85), colour=(0.11, 0.065, 0.04) if k != 1 else (0.06, 0.05, 0.045),
                        length=1.15, salt=690 + k, facing=math.radians(180))
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.room_haze(0.012, (0.9, 0.8, 0.7), 0.4, X0, X1, Y0, Y1, H)
    return C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - Vector((3.0, TY, TH))).length, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("D10")
    C.write_log("s_d10")


main()
