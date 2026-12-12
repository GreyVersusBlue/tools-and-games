"""S-C5: The Note on the Sill. Set: messenger-ways. Light: dusk. Lens: normal.

Camera inside the window embrasure of the messenger ways, above the
ledge, looking out through the open window and down. On the ledge in the
lower middle lie the unfolded charcoal note and the sealed message, sharp.
Beyond the sill the courtyard lies far below, soft and blue in the dusk:
the gate shut at its far side, a loaded wagon under canvas, and a small
knot of cloaked figures by the gate with their backs turned. Inside, the
stone is warm and dim from a torch along the corridor.

The window is opened wider than batch 1's slit (an unglazed opening with
its board shutter folded back): through the narrow slit the yard below
cannot be seen at all.

    blender -b --factory-startup -P scripts/s_c5.py -- --preview
    blender -b --factory-startup -P scripts/s_c5.py -- --final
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
from sets import messenger_ways as MW
from sets import courtyard as CY

EXPOSURE = 1.5
DROP = 14.0                       # the messenger ways' floor above the cobbles
YARD_X = -18.0                     # where the courtyard's north side (local y = 18.5) lands in world x
CAM = (-0.80, 0.0, 1.72)
DOWN = 28.5
NOTE_AT = (-1.84, 0.02)


def yard():
    """The courtyard, built at the origin, then turned so its gate faces the
    window and dropped DROP metres below. The north range (where this
    corridor is) is removed."""
    before = set(bpy.data.objects)
    CY.build()
    CY.gate_leaves(0.0)
    wg = KD.wagon("Wagon", salt=161)
    wg.location = (5.0, 6.5, 0)
    wg.rotation_euler = (0, 0, math.radians(20))
    figs = []
    for i, (x, y, a) in enumerate(((-0.8, 1.4, 0), (0.1, 1.7, 15), (0.9, 1.3, -10), (-0.2, 0.9, 5), (1.5, 1.8, 25))):
        f = KF.cloaked_figure("Merchant%d" % i, mat=C.M("wool", colour=(0.03, 0.026, 0.022)), height=1.58 + 0.04 * (i % 2))
        f.location = (x, y, 0)
        f.rotation_euler = (0, 0, math.radians(180 + a))      # facing the gate (local -Y): backs to the window
        figs.append(f)
    # the merchants' lantern on the cobbles among them: their only light
    ln = KP.signal_lantern("MerchLantern")
    ln.location = (0.3, 0.32, 0)
    C.fire_light("MerchGlow", (0.3, 0.32, 0.14), 320.0, 0.05, (1.0, 0.58, 0.25))
    bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.parent is None:
            c = sum((o.matrix_world @ Vector(b) for b in o.bound_box), Vector()) / 8 if o.type == "MESH" else o.location
            if c.y > 18.5:
                bpy.data.objects.remove(o, do_unlink=True)
    root = bpy.data.objects.new("Yard", None)
    C.link(root)
    for o in [o for o in bpy.data.objects if o not in before and o is not root]:
        if o.parent is None:
            o.parent = root
    root.rotation_euler = (0, 0, math.radians(-90))
    root.location = (YARD_X - 18.5, 0, -DROP)
    # ground and wall under the window, between the corridor and the yard
    C.box_mesh("UnderGround", (abs(YARD_X) + 1.0, 30.0, 0.2), ((YARD_X - 1.0) / 2, 0, -DROP - 0.1), C.M("cobbles"))
    C.box_mesh("WallBelow", (0.8, 8.0, DROP), (MW.WALL_OUT - 0.4, 0, -DROP / 2), C.M("limestone", scale=0.5))
    return figs


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    MW.SLIT = (-0.30, 0.30, MW.LEDGE_Z + 0.04, 1.95)
    MW.build()
    figs = yard()
    z = MW.LEDGE_Z
    sc = KP.charcoal_scrap("Note", tone=(0.50, 0.42, 0.28))
    sc.location = (NOTE_AT[0], NOTE_AT[1], z + 0.0004)
    sc.rotation_euler = (0, 0, math.radians(96))
    sc.scale = (1.8, 1.8, 1.0)          # the whole hidden message, opened out (B3 showed only its corner)
    pk = KP.sealed_scroll("Sealed", tone=(0.48, 0.39, 0.25))
    pk.location = (NOTE_AT[0] - 0.16, NOTE_AT[1] - 0.16, z + 0.0012)
    pk.rotation_euler = (0, 0, math.radians(250))
    MW.grit((NOTE_AT[0], NOTE_AT[1], z), (0.4, 0.4), n=120, salt=162)
    C.light("dusk", sun_turn=-58.0, photo=False, elev=-1.0)   # just set: no sun on the stone, the sky glows
    # the corridor torch, out of frame behind: warm on the inner stone
    tl = bpy.data.lights.new("CorridorTorch", "POINT")
    tl.energy, tl.color, tl.shadow_soft_size = 22.0, (1.0, 0.55, 0.22), 0.06
    to = bpy.data.objects.new("CorridorTorch", tl)
    C.link(to)
    to.location = (1.2, -0.55, 1.9)
    a = math.radians(DOWN)
    tgt = (CAM[0] - 10 * math.cos(a), CAM[1], CAM[2] - 10 * math.sin(a))
    focus = (Vector(CAM) - Vector((NOTE_AT[0], NOTE_AT[1], z))).length
    cam = C.camera("normal", CAM, tgt, focus=focus, fstop=4.0)
    for f in figs:
        print("figure %s: %.1f%% of frame" % (f.name, 100 * KF.guard(f, cam)))
    return cam


def main():
    C.parse_args()
    build()
    C.save_still("C5")
    C.write_log("s_c5")


main()
