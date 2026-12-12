"""S-F13: The Barrels and the Stools. Set: storeroom. Light: night-torch. Lens: normal.
Low at the end of the storeroom: four mismatched stools drawn into a ring
between stacks of barrels and sacks, one knocked over; a small horn
lantern burning low on an upturned crate in the middle; a crust of bread
and four mugs left behind; hams hanging from the rafters; chalk lines on
a barrel top. Someone has just left."""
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
from sets import storeroom as SR

EXPOSURE = 1.6
M = Vector((0.4, 0.2, 0.0))
CAM = (2.6, -2.1, 0.75)
TARGET = (-0.6, 1.6, 0.45)


def build():
    V2.install()
    SR.build()
    for i in range(5):
        g = KP.grain_sack("NSack%d" % i, salt=1710 + i)
        g.scale = (1.5, 1.5, 1.6 + 0.12 * (i % 3))
        g.location = (-1.55 + i * 0.60, SR.Y1 - 0.34 - 0.05 * (i % 2), 0)
        g.rotation_euler = (0, 0, i * 1.9)
    cr = KD.crate("Crate", size=(0.5, 0.4, 0.4), salt=1711, rope=False, seal=False)
    cr.location = M
    lt = KP.signal_lantern("Lantern")
    lt.location = (M.x, M.y, 0.4)
    C.fire_light("LanternGlow", (M.x, M.y, 0.56), 6.0, 0.03, (1.0, 0.55, 0.22))
    for k in range(4):
        a = 2 * math.pi * k / 4 + 0.4
        fn = (KD.stool, KD.stool3)[k % 2]
        st = fn("Stool%d" % k, h=0.4 + 0.04 * (k % 3), salt=1712 + k)
        st.location = (M.x + 0.75 * math.cos(a), M.y + 0.75 * math.sin(a), 0)
        if k == 2:
            st.rotation_euler = (math.radians(90), 0, a)
            st.location.z = 0.17
        mg = C.lathe("Mug%d" % k, [(0, 0), (0.035, 0), (0.037, 0.09), (0.033, 0.09), (0.031, 0.01), (0, 0.01)], 20, C.M("oak", age="worn", scale=5.0), True)
        mg.location = (M.x - 0.15 + 0.1 * k, M.y - 0.12 + 0.07 * (k % 2), 0.4)
    br = KD.bread_heel("Crust", salt=1716)
    br.location = (M.x + 0.15, M.y + 0.1, 0.4)
    r = C.rng(1717)
    for k, (x, y) in enumerate(((-2.4, -1.9), (-2.4, -1.1), (-1.6, -1.9), (2.4, 1.9), (2.4, 1.1), (-2.4, 1.0))):
        b = KD.barrel("Barrel%d" % k, h=0.8, salt=1718 + k)
        b.location = (x, y, 0)
        if k < 2:
            b2 = KD.barrel("BarrelTop%d" % k, h=0.8, salt=1730 + k)
            b2.location = (x, y, 0.8)
    for k in range(5):
        a = r.uniform(0, 6.28)
        KP.wire("Chalk%d" % k, [(-1.6 + 0.12 * math.cos(a), -1.9 + 0.12 * math.sin(a), 0.805), (-1.6 - 0.1 * math.cos(a + 0.4), -1.9 - 0.1 * math.sin(a + 0.4), 0.805)],
                0.002, C.M("flour"))
    for k in range(3):
        hm = C.lathe("Ham%d" % k, [(0, 0), (0.06, 0.03), (0.12, 0.2), (0.1, 0.32), (0.03, 0.4), (0, 0.42)], 20, C.M("salt_pork"), True)
        hm.rotation_euler = (math.pi, 0, 0)
        hm.location = (-0.8 + k * 0.7, 1.2, SR.H - 0.35)
        KP.wire("HamCord%d" % k, [(-0.8 + k * 0.7, 1.2, SR.H - 0.35), (-0.8 + k * 0.7, 1.2, SR.H - 0.25)], 0.004, C.M("rope"))
    C.light("night-torch", sun_turn=0.0, photo=False)
    sc.area("LanternSpill", (M.x + 0.2, M.y - 0.3, 1.1), (M.x, M.y, 0.2), 14.0, (1.0, 0.55, 0.25), (0.4, 0.4))
    sc.room_haze(0.01, (0.9, 0.8, 0.65), 0.4, SR.X0, SR.X1, SR.Y0, SR.Y1, SR.H)
    sc.cam("normal", CAM, TARGET, M + Vector((0, 0, 0.4)), 3.2)


sc.run("F13", "s_f13", EXPOSURE, build)
