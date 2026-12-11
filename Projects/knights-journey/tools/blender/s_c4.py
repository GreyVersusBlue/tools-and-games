"""S-C4: The Bundle on the Barrel. Set: storeroom. Light: night-torch. Lens: table.

Camera at the height of a barrel lid in the dark storeroom. On the lid a
linen cloth is spread with round dark loaves and heel-ends, carrots,
turnips and onions and a strip of salted pork, lit warm by a horn lantern
on the keg beside it. Behind, the doorway to the passage is dark, but an
orange torch glow is growing on its far wall: someone is coming.

    blender -b --factory-startup -P scripts/s_c4.py -- --preview
    blender -b --factory-startup -P scripts/s_c4.py -- --final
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
from sets import storeroom as SR

EXPOSURE = 0.1
BARREL = (0.45, -0.95)
DOOR_X = -0.9
CAM = (1.55, 0.42, 1.08)
TARGET = (-0.62, -2.62, 0.55)


def bundle(top):
    """The food on its cloth, on the barrel lid at height `top`."""
    bx, by = BARREL

    def fn(x, y):
        rr = math.hypot(x, y)
        z = 0.003 * math.sin(x * 40.0) * math.sin(y * 31.0)
        if rr > 0.2:                      # falls over the lid's edge
            z -= (rr - 0.2) * 2.2
            k = 0.2 / rr + (1 - 0.2 / rr) * 0.55
            x, y = x * k, y * k
        return (x, y, z)
    cl = KP.sheet("Cloth", 0.50, 0.44, 30, 26, C.M("linen", colour=(0.42, 0.38, 0.30)), fn, thick=0.002)
    cl.location = (bx, by, top + 0.003)
    cl.rotation_euler = (0, 0, math.radians(18))
    z = top + 0.006
    F, R = Vector((0.55, 0.83, 0)).normalized(), Vector((-0.83, 0.55, 0)).normalized()

    def P(f, r):
        v = Vector((bx, by, 0)) + F * f + R * r
        return (v.x, v.y, z)
    yaw = math.atan2(F.y, F.x)
    l1 = KP.loaf("Loaf1", R=0.07, H=0.055, salt=81)
    l1.location = P(-0.10, -0.06)
    l2 = KP.loaf("Loaf2", R=0.06, H=0.05, salt=82)
    l2.location = P(-0.08, 0.09)
    l3 = KP.loaf("Loaf3", R=0.05, H=0.042, salt=80)
    l3.location = P(0.02, 0.14)
    h1 = KD.bread_heel("Heel1", salt=83)            # crust up, the cut face away
    h1.location = P(0.03, -0.12)
    h1.rotation_euler = (0, 0, yaw + math.radians(180))
    for k, (f, r, a) in enumerate(((0.13, -0.10, 25), (0.15, -0.04, 40))):
        c = KD.carrot("Carrot%d" % k, L=0.14, salt=85 + k)
        c.location = P(f, r)
        c.rotation_euler = (0, 0, yaw + math.radians(a))
    t = KD.turnip("Turnip", salt=87)
    t.location = P(0.12, 0.10)
    for k, (f, r) in enumerate(((0.06, 0.02), (0.16, 0.06))):
        o = KD.onion("Onion%d" % k, R=0.03, salt=88 + k, red=(k == 1))
        o.location = P(f, r)
    pork = C.box_mesh("Pork", (0.16, 0.045, 0.022), (0, 0, 0), C.M("salt_pork"))
    KP.displace(pork, 0.003, 0.02, 90, levels=2)
    pork.location = P(-0.01, -0.01)
    pork.location.z += 0.011
    pork.rotation_euler = (0, 0, yaw + math.radians(70))
    KD.crumbs("PorkSalt", P(-0.01, -0.01)[:2], (0.16, 0.08), 120, "salt", salt=91, z=z + 0.02)


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    SR.build()
    glow = SR.south_door(DOOR_X)
    b = KD.barrel("Barrel", salt=92)
    b.location = (BARREL[0], BARREL[1], 0)
    bundle(0.80)
    # the lantern on a second barrel just to the left: side light across the food
    LX, LY = BARREL[0] + 0.46, BARREL[1] - 0.28
    k = KD.barrel("Barrel3", salt=93)
    k.location = (LX, LY, 0)
    ln = KP.signal_lantern("Lantern")
    ln.location = (LX, LY, 0.80)
    ln.rotation_euler = (0, 0, math.radians(-30))
    # a little more of the lantern's light (the cutout's candle is tuned for a close-up)
    C.fire_light("LanternFill", (LX - 0.02, LY + 0.06, 0.88), 16.0, 0.05, (1.0, 0.62, 0.30))
    SR.sacks_along_north(5, salt=94)
    for i, (x, y) in enumerate(((-2.2, -1.9), (-2.4, -1.2), (1.8, -2.0))):
        s = KD.sack("SSack%d" % i, salt=96 + i)
        s.location = (x, y, 0)
    b2 = KD.barrel("Barrel2", salt=99)
    b2.location = (2.3, -1.6, 0)
    SR.braids(salt=100)
    # the torch round the corner of the passage: an orange glow on its walls
    tl = bpy.data.lights.new("PassageTorch", "POINT")
    tl.energy, tl.color, tl.shadow_soft_size = 260.0, (1.0, 0.45, 0.14), 0.08
    to = bpy.data.objects.new("PassageTorch", tl)
    C.link(to)
    to.location = glow
    C.light("night-torch")
    C.haze(0.006, (0.9, 0.7, 0.5), 0.6, box=((SR.X0 + 0.03, SR.Y0 - 4.5, 0.03), (SR.X1 - 0.03, SR.Y1 - 0.03, SR.H - 0.03)))
    focus = (Vector(CAM) - Vector((BARREL[0], BARREL[1], 0.82))).length
    return C.camera("table", CAM, TARGET, focus=focus, fstop=2.8)


def main():
    C.parse_args()
    build()
    C.save_still("C4")
    C.write_log("s_c4")


main()
