"""S-B3: The Second Parchment. Set: messenger-ways. Light: late. Lens: table.

Camera at sill height, sitting inside the deep window embrasure with the
slit at its back, looking out along the ledge into the corridor. On the
ledge, mid-frame, lies the folded parchment sealed with a plain red wax
blob; a smaller creased scrap with smudged charcoal marks sticks out from
behind it. The low gold sun comes in through the slit over the camera's
shoulder, catches the wax and the grit on the stone and lays a bright bar
on the far wall. Beyond, soft and dim: the woodland tapestry, the round
door with the newel stair curving up, the corridor running off north.

    blender -b --factory-startup -P scripts/s_b3.py -- --preview
    blender -b --factory-startup -P scripts/s_b3.py -- --final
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
from sets import messenger_ways as MW

SUN_TURN = -92.0          # the sun low in the west, straight behind the slit
EXPOSURE = 0.05
CAM = (-1.9, -0.04, 1.15)
SCROLL_AT = (-1.2, 0.04)
TARGET = (5.0, 0.12, 0.0)      # a little down the corridor: the ledge low-middle, the corridor above it


def _lamp(name, kind, loc, energy, colour, rot=None, size=None):
    L = bpy.data.lights.new(name, kind)
    L.energy, L.color = energy, colour
    if size:
        L.shape, L.size, L.size_y = "RECTANGLE", size[0], size[1]
    o = bpy.data.objects.new(name, L)
    C.link(o)
    o.location = loc
    if rot:
        o.rotation_euler = rot
    o.visible_camera = False
    return o


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MW.build()
    z = MW.LEDGE_Z
    # the hidden scrap first, under the packet and sticking out behind it
    sc = KP.charcoal_scrap("Scrap", tone=(0.46, 0.38, 0.25))
    sc.location = (SCROLL_AT[0] + 0.09, SCROLL_AT[1] - 0.03, z + 0.0004)
    sc.rotation_euler = (0, 0, math.radians(90 + 14))
    pk = KP.sealed_scroll("Sealed", tone=(0.48, 0.39, 0.25))
    pk.location = (SCROLL_AT[0], SCROLL_AT[1], z + 0.0012)
    pk.rotation_euler = (0, math.radians(0.6), math.radians(270 - 8))   # wax toward the camera
    MW.grit((SCROLL_AT[0] + 0.05, SCROLL_AT[1], z), (0.45, 0.4), n=150, salt=5)
    # a bench and an unlit torch along the south wall give the corridor depth
    b = KD.bench("Bench", length=1.4, salt=8)
    b.location = (4.4, MW.Y0 + 0.22, 0)
    t = KD.wall_torch("Torch", lit=False, salt=9)
    t.location = (1.6, MW.Y0 + 0.02, 1.75)
    t.rotation_euler = (0, 0, math.pi)
    C.light("late", sun_turn=SUN_TURN, photo=False)
    # dim daylight from a second slit further along the south wall (out of frame)
    _lamp("NextWindow", "AREA", (4.4, MW.Y0 + 0.05, 1.9), 70.0, (1.0, 0.86, 0.68),
          rot=(math.radians(90), 0, 0), size=(1.2, 1.4))
    # warm bounce off the sunlit sill stone in front of the packet (the slit
    # light lands there, just out of frame below): lifts the packet and its
    # red seal out of the dark without a second visible source
    tgt = Vector((SCROLL_AT[0], SCROLL_AT[1], z + 0.01))
    bl = Vector((SCROLL_AT[0] - 0.38, SCROLL_AT[1] - 0.10, z + 0.06))
    sb = _lamp("SillBounce", "AREA", tuple(bl), 8.0, (1.0, 0.80, 0.58),
               rot=(tgt - bl).to_track_quat("-Z", "Y").to_euler(), size=(0.35, 0.25))
    sb.visible_glossy = False      # bounce off rough stone is diffuse: no glare across the ledge
    # a glow high in the stair well (its own slit, out of sight)
    _lamp("StairGlow", "POINT", (MW.XE + 1.4, 0.4, 2.2), 220.0, (1.0, 0.78, 0.5))
    C.haze(0.012, (0.95, 0.80, 0.62), 0.6, box=((MW.WALL_OUT, MW.Y0, 0), (MW.XE + 2.7, MW.Y1, MW.H)))
    focus = (Vector(CAM) - Vector((SCROLL_AT[0], SCROLL_AT[1], z))).length
    return C.camera("table", CAM, TARGET, focus=focus, fstop=4.0)


def main():
    C.parse_args()
    build()
    C.save_still("B3")
    C.write_log("s_b3")


main()
