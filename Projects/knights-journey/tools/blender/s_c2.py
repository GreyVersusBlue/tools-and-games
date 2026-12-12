"""S-C2: Rubbing Down the Stallion. Set: stables. Light: late. Lens: normal.

Camera in the aisle at the west end of the row of stalls, looking east.
In the second stall, its lower door swung open, the black stallion stands
relaxed with its hindquarters to the aisle, seen from behind and a little
from the side; low sun through the big south door at the far end rims
its quarters and tail. In the foreground a bucket of water, a stiff brush
and a curry comb lie on the straw, and a damp rubbing cloth hangs over
the near stall's rail. A hay net hangs from a hook. Through the open door
on the right the training yard glows gold, a tiny hooded figure by a
fence post with its back turned.

Light: the procedural 'late' sky with the sun lowered to 8 degrees so its
light reaches under the door lintel to the horse (noted in the report).

    blender -b --factory-startup -P scripts/s_c2.py -- --preview
    blender -b --factory-startup -P scripts/s_c2.py -- --final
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
from sets import stables as ST

EXPOSURE = 0.8
CAM = (0.85, 0.25, 1.50)
TARGET = (9.0, 1.45, 0.45)


def hung_cloth(name, rail_xy, rail_z, w=0.5, drop=0.36):
    """A damp cloth hung over a rail running along X."""
    def fn(x, y):
        # y across the rail: falls on both sides
        d = abs(y)
        z = rail_z + 0.05 - (d * 1.8 if d < 0.03 else 0.054 + (d - 0.03) * 3.2) + 0.008 * math.sin(x * 30)
        yy = math.copysign(min(d, 0.05) + max(0.0, d - 0.05) * 0.15, y)
        return (x, yy, z)
    cl = KP.sheet(name, w, drop * 2, 20, 30, C.M("linen", colour=(0.30, 0.27, 0.21)), fn, thick=0.002)
    cl.location = (rail_xy[0], rail_xy[1], 0)
    return cl


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    P = ST.build(open_upper=False, door_open=True)
    ST.yard_beyond()
    # stalls 1 and 2 are open standing stalls: no front, the partition between
    # them stops short of the aisle, so the stallion's quarters show
    def drop(name):
        ob = bpy.data.objects.get(name)
        if ob:
            for ch in list(ob.children_recursive):
                bpy.data.objects.remove(ch, do_unlink=True)
            bpy.data.objects.remove(ob, do_unlink=True)
    for k in (1, 2):
        for n in ("Front%dL" % k, "Front%dR" % k, "FrontRail%d" % k, "Door%dL" % k, "Door%dU" % k):
            drop(n)
    s1 = P["stalls"][2]
    a, b = s1["x"]
    for n in ("Part1_%d" % int(a * 10), "Part2_%d" % int(a * 10), "Post1_%d" % int(a * 10), "Post2_%d" % int(a * 10)):
        drop(n)
    C.box_mesh("ShortPart", (0.06, ST.YS1 - 2.7, 1.55), (a, (2.7 + ST.YS1) / 2, 0.775), C.M("planks", kind="old", scale=0.8))
    C.box_mesh("ShortPartPost", (0.14, 0.14, 1.7), (a, 2.7, 0.85), C.M("oak", age="dark"))
    hs = KF.horse("Stallion", coat="black", height=1.6, head_down=0.2)
    hs.location = ((a + b) / 2 - 0.1, 2.55, 0)
    hs.rotation_euler = (0, 0, math.radians(90 - 12))          # facing the manger, quarters to the aisle
    # the near stall's rail with the damp cloth, the hay net on a hook
    a0, b0 = P["stalls"][0]["x"]
    hung_cloth("RubCloth", (a0 + 2.6, ST.YA1), 1.38)
    hk = KD.hook("NetHook")
    hk.location = (a0 + 0.1, ST.YA1 - 0.08, 2.65)
    hk.rotation_euler = (0, 0, 0)
    net = KD.hay_bundle("HayNet", size=(0.4, 0.35, 0.45), n=900, salt=260)
    net.location = (a0 + 0.1, ST.YA1 - 0.30, 2.15)
    # bucket, brush and comb on the straw in the foreground
    bk = KD.bucket("Bucket", salt=261, water=True)
    bk.location = (6.3, 0.35, 0)
    br = sc.brush()
    br.location = (5.5, 0.85, 0.0)
    br.rotation_euler = (0, 0, math.radians(30))
    cc = sc.curry_comb()
    cc.location = (5.9, -0.05, 0.0)
    cc.rotation_euler = (0, 0, math.radians(-60))
    # the tiny figure by the far fence post, back to the camera
    cam = C.camera("normal", CAM, TARGET, focus=(Vector(CAM) - Vector(hs.location)).length, fstop=4.0)
    f = KF.cloaked_figure("Watcher", mat=C.M("wool", colour=(0.10, 0.08, 0.06)), height=1.7)
    KF.place(f, (47.0, -7.7, 0), math.radians(160), cam)
    C.light("late", sun_turn=122.0, photo=False, elev=8.0)
    # gold light bouncing in off the sunlit yard through the big door
    L = bpy.data.lights.new("DoorBounce", "AREA")
    L.energy, L.color, L.shape, L.size, L.size_y = 400.0, (1.0, 0.78, 0.50), "RECTANGLE", 2.2, 2.4
    lo = bpy.data.objects.new("DoorBounce", L)
    C.link(lo)
    d0, d1, dh = ST.DOOR
    lo.location = ((d0 + d1) / 2, ST.YA0 - 0.3, 1.2)
    lo.rotation_euler = (Vector((4.0, 2.5, 1.0)) - Vector(lo.location)).to_track_quat("-Z", "Y").to_euler()
    lo.visible_camera = False
    lo.visible_glossy = False
    # the low sun's own shaft from the door, aimed across the stallion's quarters
    sp = bpy.data.lights.new("SunShaft", "SPOT")
    sp.energy, sp.color, sp.spot_size, sp.spot_blend, sp.shadow_soft_size = 1500.0, (1.0, 0.70, 0.40), math.radians(16), 0.4, 0.05
    so = bpy.data.objects.new("SunShaft", sp)
    C.link(so)
    so.location = ((d0 + d1) / 2 + 0.6, ST.YA0 - 1.0, 2.3)
    so.rotation_euler = (Vector(hs.location) + Vector((-0.6, -0.4, 1.2)) - Vector(so.location)).to_track_quat("-Z", "Y").to_euler()
    C.haze(0.01, (0.95, 0.80, 0.60), 0.6, box=((ST.X0 + 0.03, ST.YA0 + 0.03, 0.03), (ST.X1 - 0.03, ST.YS1 - 0.03, ST.H - 0.03)))
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("C2")
    C.write_log("s_c2")


main()
