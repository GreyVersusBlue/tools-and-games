"""S-C3: The Loose Brick. Set: storeroom. Light: day. Lens: table.

Camera low by the base of the storeroom's east wall, level with the gap,
looking along the wall at it. One stone has been pulled out at floor
level and lies on the flags beside the hole with crumbs of mortar; through
the hole a wedge of daylight and bright grass shows, and the sun lays a
glowing patch across the salted floor. Breadcrumbs and salt grains trail
toward the hole. Barrels, a shelf and a coiled rope on a peg stand dim
along the wall to either side.

Light: the day preset's sky, with the sun lowered to 8.5 degrees (the only
way a sunbeam gets through a 19 cm hole in a 0.6 m wall); noted in the
report.

    blender -b --factory-startup -P scripts/s_c3.py -- --preview
    blender -b --factory-startup -P scripts/s_c3.py -- --final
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
from sets import storeroom as SR

EXPOSURE = 1.2
HOLE_Y = 0.25                      # centre of the gap along the east wall
HOLE = (0.32, 0.19)                # width, height
CAM = (1.15, -0.42, 0.22)
TARGET = (3.0, 0.22, 0.08)


def east_wall_with_gap():
    """Swap the set's plain east wall for one with a stone missing at the floor."""
    bpy.data.objects.remove(bpy.data.objects["WallE"], do_unlink=True)
    stone = C.M("limestone", scale=0.4, val=0.85, grime=0.25)   # light grime: the foot is all we see
    y0 = SR.Y0 - 0.6
    L = SR.Y1 - SR.Y0 + 1.2
    u = HOLE_Y - y0
    hole = (u - HOLE[0] / 2, -0.12, u + HOLE[0] / 2, HOLE[1])
    for p in KA.wall_with_opening("WallE", L, SR.H, 0.6, hole, stone, axis="Y"):
        p.location = (SR.X1 + 0.3, y0, 0)
    # the reveal of the hole is rougher, darker: old mortar faces
    m = C.M("limestone", scale=0.25, val=0.75)
    for s in (-1, 1):
        C.box_mesh("GapSide%d" % s, (0.6, 0.012, HOLE[1]), (SR.X1 + 0.3, HOLE_Y + s * (HOLE[0] / 2 - 0.006), HOLE[1] / 2), m)
    C.box_mesh("GapTop", (0.6, HOLE[0], 0.012), (SR.X1 + 0.3, HOLE_Y, HOLE[1] - 0.006), m)


def outside():
    """Grass beyond the wall, bright in the sun."""
    g = C.box_mesh("Grass", (8.0, 10.0, 0.1), (SR.X1 + 4.6, 0, -0.05), C.M("meadow"))
    KD.hay_scatter("Blades", (SR.X1 + 0.75, HOLE_Y, 0), 0.3, 900, mat=C.M("foliage", colour=(0.10, 0.24, 0.05)),
                   salt=61, floor=0.0, length=(0.04, 0.12))
    return g


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    SR.build()
    east_wall_with_gap()
    outside()
    # the pulled stone and its mortar crumbs
    st = KP.loose_wall_brick("Stone")
    st.location = (SR.X1 - 0.30, HOLE_Y - 0.36, 0)
    st.rotation_euler = (0, 0, math.radians(68))
    KD.crumbs("Mortar", (SR.X1 - 0.12, HOLE_Y - 0.12), (0.30, 0.35), 70, "mortar", salt=62)
    # salt across the floor, and a trail of breadcrumbs and salt into the hole
    KD.crumbs("Salt", (SR.X1 - 0.6, HOLE_Y - 0.3), (1.2, 1.2), 900, "salt", salt=63)
    trail = ((SR.X1 - 1.0, HOLE_Y - 0.55), (SR.X1 + 0.05, HOLE_Y))
    KD.crumbs("Bread", (SR.X1 - 0.5, HOLE_Y - 0.3), (0.6, 0.4), 34, "bread", salt=64, trail=trail)
    KD.crumbs("SaltTrail", (SR.X1 - 0.5, HOLE_Y - 0.3), (0.6, 0.4), 260, "salt", salt=65, trail=trail)
    # dim stores along the wall either side
    for i, y in enumerate((-1.15, -1.85)):
        b = KD.barrel("Barrel%d" % i, salt=66 + i)
        b.location = (SR.X1 - 0.34, y, 0)
    sh = KD.shelf("Shelf", w=1.2, h=1.7, d=0.34, n=4, salt=68)
    sh.location = (SR.X1 - 0.2, 1.35, 0)
    sh.rotation_euler = (0, 0, math.radians(90))
    for k, (dy, kind) in enumerate(((-0.35, "jug"), (0.0, "sack"), (0.32, "jug"))):
        z = KD.shelf_z(1.7, 4, 0)
        if kind == "jug":
            j = KD.clay_jug("ShelfJug%d" % k, salt=69 + k)
        else:
            j = KD.sack("ShelfSack%d" % k, r=0.12, h=0.28, salt=69 + k)
        j.location = (SR.X1 - 0.2, 1.35 + dy, z)
    pg = KD.peg("Peg")
    pg.location = (SR.X1, 0.85, 0.62)
    pg.rotation_euler = (0, 0, math.radians(-90))
    co = KD.rope_coil("RopeCoil", r_out=0.13, turns=6, thick=0.009, salt=70)
    co.location = (SR.X1 - 0.06, 0.85, 0.48)
    co.rotation_euler = (math.radians(90), 0, math.radians(90))
    SR.braids(salt=71)
    # light: day sky, sun low in the east straight through the gap
    C.light("day", sun_turn=90.0, photo=False, elev=8.5)
    # warm bounce off the sunlit patch of floor inside the hole
    L = bpy.data.lights.new("FloorBounce", "AREA")
    L.energy, L.color, L.shape, L.size, L.size_y = 10.0, (1.0, 0.82, 0.60), "RECTANGLE", 0.6, 0.3
    bo = bpy.data.objects.new("FloorBounce", L)
    C.link(bo)
    bo.location = (SR.X1 - 0.30, HOLE_Y, 0.02)
    bo.rotation_euler = (0, 0, 0)          # area lights shine down -Z: flip to face up
    bo.rotation_euler = (math.pi, 0, 0)
    bo.visible_camera = False
    bo.visible_glossy = False
    # cool skylight from the west slit behind the camera: lifts the stone walls
    F = bpy.data.lights.new("SlitSky", "AREA")
    F.energy, F.color, F.shape, F.size, F.size_y = 11.0, (0.80, 0.88, 1.0), "RECTANGLE", 0.6, 0.8
    fo = bpy.data.objects.new("SlitSky", F)
    C.link(fo)
    fo.location = (0.0, -0.9, 1.0)
    fo.rotation_euler = (Vector((3.0, 0.25, 0.2)) - Vector((0.0, -0.9, 1.0))).to_track_quat("-Z", "Y").to_euler()
    fo.visible_camera = False
    C.haze(0.009, (0.95, 0.90, 0.80), 0.7, box=((SR.X0 + 0.03, SR.Y0 + 0.03, 0.03), (SR.X1 - 0.03, SR.Y1 - 0.03, SR.H - 0.03)))
    focus = (Vector(CAM) - Vector((SR.X1, HOLE_Y, 0.07))).length
    return C.camera("table", CAM, TARGET, focus=focus, fstop=2.8)


def main():
    C.parse_args()
    build()
    C.save_still("C3")
    C.write_log("s_c3")


main()
