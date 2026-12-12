"""S-D6: Leftovers, Counted. Set: storeroom. Light: dawn. Lens: table.

Camera at tabletop level by a plain table under the storeroom's west
wall, beside the low window slit, as the first pale light comes in. Three
willow baskets stand in a row, sorted: day-old loaves, vegetable
trimmings (carrot tops, onion ends, cabbage leaves) and clean bones. A
notched tally stick with a twist of cord lies in front of them, with a
clay jug and a wooden spoon. Sacks and barrels wait in the shadow; a pale
square of dawn light lies on the floor.

Light: the procedural dawn sky with its sun raised to 9 degrees so it can
clear the slit's sill and reach the floor (as the batch 1 interiors do);
noted in the report.

    blender -b --factory-startup -P scripts/s_d6.py -- --preview
    blender -b --factory-startup -P scripts/s_d6.py -- --final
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

EXPOSURE = 0.9
TX, TY, TH = SR.X0 + 0.42, -0.30, 0.76     # table centre (long axis along Y)
CAM = (-1.10, -0.95, 1.22)
TARGET = (-2.60, -0.36, 0.72)


def trimmings(name, loc, salt):
    """A basket of vegetable trimmings."""
    b = KD.basket(name, r=0.15, h=0.12, salt=salt, handle=False)
    b.location = loc
    x, y, z = loc
    r = C.rng(salt)
    for k in range(9):
        lf = KD.cabbage_leaf("%s_leaf%d" % (name, k), s=0.09, salt=salt + k)
        lf.location = (x + r.uniform(-0.06, 0.06), y + r.uniform(-0.06, 0.06), z + 0.06 + k * 0.008)
        lf.rotation_euler = (r.uniform(-0.4, 0.4), r.uniform(-0.4, 0.4), r.uniform(0, 6.3))
    for k in range(4):
        c = KD.carrot("%s_top%d" % (name, k), L=0.022, salt=salt + 10 + k)
        c.location = (x + r.uniform(-0.07, 0.07), y + r.uniform(-0.07, 0.07), z + 0.08 + r.uniform(0, 0.02))
        c.rotation_euler = (r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), r.uniform(0, 6.3))
    for k in range(3):
        o = KD.onion("%s_end%d" % (name, k), R=0.018, salt=salt + 20 + k)
        o.location = (x + r.uniform(-0.06, 0.06), y + r.uniform(-0.06, 0.06), z + 0.085)
        o.rotation_euler = (r.uniform(1.0, 2.0), 0, r.uniform(0, 6.3))
    return b


def bones(name, loc, salt):
    b = KD.basket(name, r=0.15, h=0.12, salt=salt, handle=False)
    b.location = loc
    x, y, z = loc
    r = C.rng(salt)
    for k in range(5):
        bn = KD.bone("%s_b%d" % (name, k), L=r.uniform(0.12, 0.18), salt=salt + k)
        bn.location = (x + r.uniform(-0.05, 0.05), y + r.uniform(-0.05, 0.05), z + 0.04 + k * 0.018)
        bn.rotation_euler = (r.uniform(-0.2, 0.2), r.uniform(-0.2, 0.2), r.uniform(0, 6.3))
    return b


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    SR.build()
    t = KD.table("Table", L=1.4, W=0.66, H=TH, salt=101)
    t.location = (TX, TY, 0)
    t.rotation_euler = (0, 0, math.radians(90))
    # three baskets in a row along the table: bread, trimmings, bones
    xb = TX + 0.04
    bb = KP.day_old_bread_basket("BreadBasket")
    bb.location = (xb, TY - 0.42, TH)
    bb.rotation_euler = (0, 0, math.radians(80))
    trimmings("Trim", (xb, TY + 0.0, TH), 110)
    bones("Bones", (xb, TY + 0.38, TH), 130)
    ts = KD.tally_stick("Tally", salt=140)
    ts.location = (TX + 0.24, TY - 0.05, TH)
    ts.rotation_euler = (0, 0, math.radians(84))
    jg = KD.clay_jug("Jug", salt=141)
    jg.location = (TX - 0.14, TY - 0.62, TH)
    sp = KD.wooden_spoon("Spoon")
    sp.location = (TX + 0.22, TY + 0.36, TH)
    sp.rotation_euler = (0, 0, math.radians(110))
    # stores in the shadow
    SR.sacks_along_north(5, salt=142)
    for i, (x, y) in enumerate(((-1.6, -2.0), (-0.95, -2.1))):
        b = KD.barrel("Barrel%d" % i, salt=150 + i)
        b.location = (x, y, 0)
    for i, (x, y) in enumerate(((-2.5, -1.7), (-2.3, -2.15))):
        s = KD.sack("WSack%d" % i, salt=152 + i)
        s.location = (x, y, 0)
    SR.braids(salt=154)
    C.light("dawn", sun_turn=-78.0, photo=False, elev=9.0)
    # the dawn sky through the slit is the only fill: a soft cool panel in the reveal
    F = bpy.data.lights.new("SlitSky", "AREA")
    F.energy, F.color, F.shape, F.size, F.size_y = 18.0, (0.75, 0.82, 1.0), "RECTANGLE", 0.3, 0.5
    fo = bpy.data.objects.new("SlitSky", F)
    C.link(fo)
    fo.location = (SR.X0 - 0.05, SR.SLIT_Y, 0.85)
    fo.rotation_euler = (Vector((1.0, -0.6, -0.15))).to_track_quat("-Z", "Y").to_euler()
    fo.visible_camera = False
    # grey dawn light from the stair door behind the camera (out of frame)
    G = bpy.data.lights.new("DoorFill", "AREA")
    G.energy, G.color, G.shape, G.size, G.size_y = 13.0, (0.82, 0.86, 0.95), "RECTANGLE", 1.0, 1.6
    go = bpy.data.objects.new("DoorFill", G)
    C.link(go)
    go.location = (0.4, -1.4, 1.4)
    go.rotation_euler = (Vector((TX, TY, TH)) - Vector((0.4, -1.4, 1.4))).to_track_quat("-Z", "Y").to_euler()
    go.visible_camera = False
    go.visible_glossy = False
    C.haze(0.01, (0.85, 0.85, 0.90), 0.6, box=((SR.X0 + 0.03, SR.Y0 + 0.03, 0.03), (SR.X1 - 0.03, SR.Y1 - 0.03, SR.H - 0.03)))
    focus = (Vector(CAM) - Vector((xb, TY, TH + 0.06))).length
    return C.camera("table", CAM, TARGET, focus=focus, fstop=2.8)


def main():
    C.parse_args()
    build()
    C.save_still("D6")
    C.write_log("s_d6")


main()
