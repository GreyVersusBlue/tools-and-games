"""S-D12: The Sealing Table. Set: messenger-ways. Light: day. Lens: table.

Camera at tabletop level at the messengers' bench table, set against the
south wall of the corridor near the window embrasure. A rolled scroll
tied with a plain ribbon has a fresh blob of red wax on its tie, still
soft and glossy; a pewter seal matrix lies beside it, face down, with a
lit beeswax candle for melting and a stick of red wax. Behind, oak
pigeonholes of rolled messages fill the wall, soft out of focus. Daylight
comes from the embrasure on the right.

    blender -b --factory-startup -P scripts/s_d12.py -- --preview
    blender -b --factory-startup -P scripts/s_d12.py -- --final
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

EXPOSURE = 0.2
TX, TY, TH = 0.85, MW.Y0 + 0.34, 0.76       # table centre (long axis along X)
SCROLL = (0.80, MW.Y0 + 0.36)
CAM = (0.0, 0.12, 1.00)
TARGET = (1.80, -0.92, 0.82)


def pewter_seal(name="PewterSeal"):
    """A small pewter seal matrix: a round face with a plain raised ring
    (no device), a conical body and a pierced loop. Lies on its side."""
    pw = C.M("pewter")
    body = C.lathe(name + "_body", [(0.0, 0.0), (0.016, 0.0), (0.017, 0.004), (0.010, 0.01), (0.005, 0.03),
                                    (0.006, 0.036), (0.0, 0.037)], 32, pw, True)
    loop = KP.wire(name + "_loop", [(0.0, -0.005, 0.036), (0.0, -0.006, 0.043), (0.0, 0.0, 0.047), (0.0, 0.006, 0.043),
                                    (0.0, 0.005, 0.036)], 0.0016, pw)
    g = KP.group(name, [body, loop])
    return g


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MW.build()
    t = KD.table("Table", L=1.5, W=0.6, H=TH, salt=171)
    t.location = (TX, TY, 0)
    ph = KD.pigeonholes("Pigeonholes", cols=12, rows=6, cell=0.17, depth=0.28, salt=172)
    ph.location = (2.75, MW.Y0 + 0.15, 0.62)
    ph.rotation_euler = (0, 0, math.pi)      # open side toward the room (+Y)
    # the scroll being sealed: ribbon tie, a soft new blob of wax on it
    sc = KP.rolled_scroll("Scroll", L=0.26, turns=6.0, tone=(0.55, 0.46, 0.30), tie="ribbon",
                          tie_col=(0.06, 0.10, 0.26), seal_col=(0.55, 0.02, 0.02), seal_r=0.021, salt=173)
    sc.location = (SCROLL[0], SCROLL[1], TH)
    sc.rotation_euler = (0, 0, math.radians(-12))
    ps = pewter_seal()
    ps.location = (SCROLL[0] + 0.12, SCROLL[1] + 0.12, TH + 0.017)
    ps.rotation_euler = (0, math.radians(90), math.radians(30))
    cd = KD.candle("Candle", h=0.12, holder="pewter", salt=174)
    cd.location = (SCROLL[0] - 0.22, SCROLL[1] + 0.03, TH)
    wx = C.lathe("WaxStick", [(0.0, 0.0), (0.006, 0.0), (0.006, 0.11), (0.004, 0.115), (0.0, 0.116)], 16,
                 C.M("wax", colour=(0.50, 0.03, 0.025)), True)
    wx.rotation_euler = (0, math.radians(90), math.radians(-30))
    wx.location = (SCROLL[0] - 0.12, SCROLL[1] + 0.16, TH + 0.006)
    ik = KD.inkpot_quill("Ink", salt=175)
    ik.location = (SCROLL[0] + 0.40, SCROLL[1] - 0.10, TH)
    # a finished packet and a second scroll waiting at the far end
    s2 = KP.rolled_scroll("Scroll2", L=0.22, turns=5.0, tone=(0.50, 0.42, 0.28), tie="cord", salt=176)
    s2.location = (TX + 0.50, TY + 0.02, TH)
    s2.rotation_euler = (0, 0, math.radians(8))
    C.light("day", sun_turn=-90.0, photo=False, elev=22.0)
    # the bright embrasure to the right: daylight off the sunlit ledge and reveals
    L = bpy.data.lights.new("Embrasure", "AREA")
    L.energy, L.color, L.shape, L.size, L.size_y = 160.0, (1.0, 0.95, 0.88), "RECTANGLE", 1.0, 1.4
    lo = bpy.data.objects.new("Embrasure", L)
    C.link(lo)
    lo.location = (MW.X0 + 0.05, 0.0, 1.6)
    lo.rotation_euler = (Vector((TX, TY, TH)) - Vector((MW.X0 + 0.05, 0.0, 1.6))).to_track_quat("-Z", "Y").to_euler()
    lo.visible_camera = False
    C.haze(0.004, (0.95, 0.90, 0.82), 0.6, box=((MW.X0 + 0.03, MW.Y0 + 0.03, 0.03), (MW.XE - 0.03, MW.Y1 - 0.03, MW.H - 0.03)))
    focus = (Vector(CAM) - Vector((SCROLL[0], SCROLL[1], TH + 0.02))).length
    return C.camera("table", CAM, TARGET, focus=focus, fstop=1.6)


def main():
    C.parse_args()
    build()
    C.save_still("D12")
    C.write_log("s_d12")


main()
