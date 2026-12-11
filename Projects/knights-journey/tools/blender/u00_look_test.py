"""U00 look test: an oak table in a stone room with one of each material
from ART.md 2.3, rendered `day` (sun through a shuttered window) and
`night-torch`. Proves common.py; fix materials here, not later.

    blender -b --factory-startup -P scripts/u00_look_test.py -- --preview --light both
    blender -b --factory-startup -P scripts/u00_look_test.py -- --final --light both

Ships previews/look-test.webp (day) and previews/look-test-night.webp.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import common as C
import kit_props as KP
import kit_dressing as KD

TABLE_H = 0.76
SUN_TURN = -90.0         # sun comes in through the window on the left (-X wall)
EXPOSURE = {"day": -0.6, "night-torch": 0.0}   # interiors: the day preset's sky, opened up for a room


def room():
    stone = C.M("limestone", scale=0.6)
    floor = C.M("flagstone", scale=0.5, val=0.8)
    W, D, H = 4.0, 4.0, 3.2
    # floor and walls; window opening in the left wall
    C.box_mesh("Floor", (W, D, 0.1), (0, 0, -0.05), floor)
    C.box_mesh("WallBack", (W, 0.4, H), (0, D / 2 + 0.2, H / 2), stone)
    C.box_mesh("WallRight", (0.4, D, H), (W / 2 + 0.2, 0, H / 2), stone)
    C.box_mesh("WallFront", (W, 0.4, H), (0, -D / 2 - 0.2, H / 2), stone)
    C.box_mesh("Ceil", (W + 1, D + 1, 0.2), (0, 0, H + 0.1), C.M("planks", kind="old", scale=0.6))
    # left wall with a deep window
    import kit_arch as KA
    win = (D / 2 - 0.2, 1.05, D / 2 + 0.9, 2.45)          # u0, z0, u1, z1 along the wall
    for p in KA.wall_with_opening("WallLeft", D, H, 0.6, win, stone, axis="Y"):
        p.location = (-W / 2 - 0.3, -D / 2, 0)
    # ledge and an open shutter folded back
    C.box_mesh("Sill", (0.6, 1.1, 0.06), (-W / 2 - 0.3, 0.35, 1.02), C.M("ashlar"))
    sh = KD.shutter("Shutter", 0.4, 0.86)
    sh.rotation_euler = (0, 0, math.radians(-100))
    sh.location = (-W / 2 + 0.02, -0.2, 1.07)
    sh2 = KD.shutter("Shutter2", 0.5, 1.3)
    sh2.rotation_euler = (0, 0, math.radians(100))
    sh2.location = (-W / 2 + 0.02, 0.9, 1.07)
    return W, D, H


def table():
    oak = C.M("planks", kind="old", scale=0.9, val=1.15, tint=(1.0, 0.86, 0.68))
    top = C.box_mesh("TableTop", (1.8, 0.95, 0.07), (0, 0.3, TABLE_H - 0.035), oak)
    C.bevel(top, 0.008, 3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            C.box_mesh("Leg%d%d" % (sx, sy), (0.09, 0.09, TABLE_H - 0.07), (sx * 0.78, 0.3 + sy * 0.36, (TABLE_H - 0.07) / 2),
                       C.M("oak", age="dark"))


def things():
    z = TABLE_H
    out = []

    def put(ob, x, y, rz=0.0, tilt=(0, 0)):
        ob.location = (x, y, z + ob.location.z)
        ob.rotation_euler = (tilt[0], tilt[1], rz)
        out.append(ob)
        return ob

    put(KD.rope_coil("Coil", 0.09, 4.0, 0.009, salt=3), -0.58, 0.46)
    put(KD.folded_cloth("Linen", 0.20, 0.15, 3, C.M("linen", colour=(0.72, 0.68, 0.58))), -0.35, 0.18, 0.2)
    put(KD.leather_strip("Tack", 0.30), -0.10, 0.03, 0.15)
    put(KD.pewter_cup("Cup"), -0.05, 0.50, 2.2)
    bk = KP.buckle("Buckle", 0.03, 0.034, 0.0026)
    bk.rotation_euler = (math.radians(90), 0, 0.4)
    bk.location = (0.14, 0.12, z + 0.0026)
    out.append(bk)
    put(KD.coin("Coin", "silver", salt=4), 0.25, 0.05)
    put(KD.ring("Ring", "gold"), 0.32, 0.14)
    put(KD.wax_lump("Wax", salt=5), 0.22, 0.30)
    put(KD.candle("Candle", lit=False, salt=6), 0.62, 0.52)
    sh = put(KD.parchment_sheet("Parchment", 0.24, 0.17, True, salt=7), 0.44, 0.10, -0.12)
    sh.location.z = z + 0.001
    put(KD.bread_heel("Bread", salt=8), 0.05, 0.28, -0.7)
    hay = KD.hay_scatter("Hay", (-0.30, 0.55, z), 0.12, 700, salt=9, heap=0.05, floor=z, length=(0.05, 0.18))
    out.append(hay)
    return out


def build(light):
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE[light])
    W, D, H = room()
    table()
    things()
    if light == "day":
        # interiors use the procedural day sky with the sun lowered so the
        # beam through the window reaches the table (the sky photo's sun is
        # fixed at 48 degrees)
        C.light("day", sun_turn=SUN_TURN, photo=False, elev=21.0)
    else:
        C.light("night-torch", sun_turn=SUN_TURN)
        # the candle on the table is lit, and a torch burns on the back wall
        bpy.data.objects.remove(bpy.data.objects["Candle"], do_unlink=True)
        c = KD.candle("CandleLit", lit=True, salt=6)
        c.location = (0.62, 0.52, TABLE_H)
        t = KD.wall_torch("Torch", glow=0.5)
        t.location = (1.2, D / 2, 1.7)
    C.haze(0.02, (0.9, 0.86, 0.80), 0.4, box=((-W / 2, -D / 2, 0), (W / 2, D / 2, H)))
    C.camera("table", (0.0, -1.05, 1.36), (0.0, 0.33, TABLE_H), fstop=8.0)


def main():
    a = C.parse_args(lambda p: p.add_argument("--light", default="both"))
    for light in (["day", "night-torch"] if a.light == "both" else [a.light]):
        build(light)
        C.save_still("look-test" if light == "day" else "look-test-night", kind="preview")
    C.write_log("u00")


main()
