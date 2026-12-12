"""S-D4: A Stable Made Ready. Set: stables. Light: dusk. Lens: normal.

Camera in the stable aisle at the west end at the evening hour, looking
down the row of empty stalls, each deep in clean straw, their upper doors
folded back. On the near post hangs a horn lantern, and beside it a
folded parchment with faint lines is pinned. A heavy iron-banded oak bar
has been fitted across the nearest stall. Coiled lead ropes hang on pegs,
a water trough stands against the wall and the loft ladder climbs at the
far end, where the open door lets in the deep blue of dusk.

    blender -b --factory-startup -P scripts/s_d4.py -- --preview
    blender -b --factory-startup -P scripts/s_d4.py -- --final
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
import sc
from sets import stables as ST

EXPOSURE = 0.55
CAM = (0.75, -0.55, 1.62)
TARGET = (13.0, 0.75, 1.05)


def heavy_bar(name, x0, x1, y, z):
    """An extra oak bar across a stall front, bound with iron bands, resting
    in forged iron brackets on the posts."""
    oak = C.M("oak", age="dark", scale=2.0)
    iron = C.M("iron", kind="forged")
    L = x1 - x0
    parts = [C.box_mesh(name, (L + 0.2, 0.14, 0.16), ((x0 + x1) / 2, y - 0.16, z), oak)]
    for k in range(5):
        x = x0 + 0.1 + k * (L - 0.2) / 4
        parts.append(C.box_mesh("%s_band%d" % (name, k), (0.05, 0.155, 0.175), (x, y - 0.16, z), iron))
    for x in (x0, x1):
        parts.append(C.box_mesh("%s_brk%d" % (name, int(x * 10)), (0.06, 0.26, 0.04), (x, y - 0.13, z - 0.1), iron))
        parts.append(C.box_mesh("%s_brkU%d" % (name, int(x * 10)), (0.06, 0.04, 0.2), (x, y - 0.26, z - 0.02), iron))
    return parts


def pinned_letter(name, loc):
    """A folded parchment with faint lines pinned flat to a post (facing -Y)."""
    def fn(x, y):
        return (x, y, 0.002 * math.sin(x * 60) + (0.004 if y > 0.02 else 0.0))
    sh = KP.sheet(name, 0.14, 0.18, 14, 18, C.M("paper", ink=True, tone=(0.50, 0.42, 0.28), lines=26.0, ink_amt=0.25),
                  fn, thick=0.0008)
    sh.rotation_euler = (math.radians(90), 0, 0)
    sh.location = loc
    nail = C.lathe(name + "_nail", [(0, 0), (0.005, 0), (0.004, 0.004), (0, 0.005)], 10, C.M("iron"))
    nail.rotation_euler = (math.radians(90), 0, 0)
    nail.location = (loc[0], loc[1] - 0.004, loc[2] + 0.075)
    return sh


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    P = ST.build(open_upper=False, door_open=True)
    ST.yard_beyond()
    # upper leaves folded right back flat against the fronts
    sc.rough_stalls(P, ST, high=True, upper=-172.0)
    a0, b0 = P["stalls"][0]["x"]
    heavy_bar("Bar", a0, b0, ST.YA1, 1.05)
    # the lantern on the near post and the letter pinned beside it
    post = (b0, ST.YA1 - 0.08)
    hk = KD.hook("LanternHook")
    hk.location = (post[0], post[1] - 0.0, 1.95)
    ln = KP.signal_lantern("Lantern")
    ln.location = (post[0], post[1] - 0.16, 1.55)
    C.fire_light("LanternGlow", (post[0] - 0.1, post[1] - 0.55, 1.7), 60.0, 0.05, (1.0, 0.56, 0.24))
    # a second lantern further down the aisle and a low one in the first stall
    l2 = KP.signal_lantern("LanternFar")
    l2.location = (P["stalls"][2]["x"][1], ST.YA1 - 0.24, 1.55)
    C.fire_light("LanternFarGlow", (P["stalls"][2]["x"][1], ST.YA1 - 0.60, 1.7), 70.0, 0.05, (1.0, 0.56, 0.24))
    for k in (0, 1, 2):
        a, b = P["stalls"][k]["x"]
        C.fire_light("StallWarm%d" % k, ((a + b) / 2, 3.2, 2.2), 6.0, 0.2, (1.0, 0.55, 0.25))
    pinned_letter("Letter", (post[0] + 0.0, post[1] - 0.085, 1.30))
    # coiled lead ropes on pegs along the stall fronts
    for i, x in enumerate((b0 + 0.6, b0 + 3.8, b0 + 7.0)):
        pg = KD.peg("Peg%d" % i)
        pg.location = (x, ST.YA1 - 0.04, 1.6)
        pg.rotation_euler = (0, 0, 0)
        co = KD.rope_coil("LeadCoil%d" % i, r_out=0.14, turns=5, thick=0.011, salt=270 + i)
        co.location = (x, ST.YA1 - 0.10, 1.48)
        co.rotation_euler = (math.radians(90), 0, 0)
    # water trough against the south wall
    oak = C.M("oak", age="dark")
    tx, ty = 8.4, ST.YA0 + 0.35
    for nm, size, ctr in (("TroughB", (1.6, 0.5, 0.06), (0, 0, 0.2)), ("TroughS1", (1.6, 0.05, 0.38), (0, 0.225, 0.4)),
                          ("TroughS2", (1.6, 0.05, 0.38), (0, -0.225, 0.4)), ("TroughE1", (0.05, 0.5, 0.38), (0.78, 0, 0.4)),
                          ("TroughE2", (0.05, 0.5, 0.38), (-0.78, 0, 0.4))):
        C.box_mesh(nm, size, (tx + ctr[0], ty + ctr[1], ctr[2]), oak)
    C.box_mesh("TroughWater", (1.5, 0.4, 0.01), (tx, ty, 0.52), C.M("water"))
    C.light("dusk", sun_turn=150.0, photo=False, elev=-1.5, strength=0.5)     # sun just down: only the blue sky through the door
    # the deep blue evening through the far door, as a soft panel
    L = bpy.data.lights.new("DuskDoor", "AREA")
    L.energy, L.color, L.shape, L.size, L.size_y = 25.0, (0.45, 0.60, 1.0), "RECTANGLE", 2.2, 2.4
    lo = bpy.data.objects.new("DuskDoor", L)
    C.link(lo)
    d0, d1, dh = ST.DOOR
    lo.location = ((d0 + d1) / 2, ST.YA0 - 0.4, 1.2)
    lo.rotation_euler = (Vector((9.0, 2.5, 1.0)) - Vector(lo.location)).to_track_quat("-Z", "Y").to_euler()
    lo.visible_camera = False
    C.haze(0.006, (0.90, 0.84, 0.74), 0.5, box=((ST.X0 + 0.03, ST.YA0 + 0.03, 0.03), (ST.X1 - 0.03, ST.YS1 - 0.03, ST.H - 0.03)))
    return C.camera("normal", CAM, TARGET, focus=4.0, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("D4")
    C.write_log("s_d4")


main()
