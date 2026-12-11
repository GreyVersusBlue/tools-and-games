"""S-C1: The Rope Comes Free. Set: courtyard. Light: day. Lens: long.

Camera far back on the east side of the courtyard, low, looking west-
north-west across the open cobbles toward the stable. In the sharp
foreground the freed lead rope lies slack in a loose heap. Far off by the
stable's open half-door the black stallion stands side-on with its head
lowered, a soft dark shape. A hay bale leans on the stable wall and a
trough stands at a post. Clear, still noon light.

    blender -b --factory-startup -P scripts/s_c1.py -- --preview
    blender -b --factory-startup -P scripts/s_c1.py -- --final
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
from sets import courtyard as CY

SUN_TURN = 256.0
EXPOSURE = -0.6
CAM = Vector((13.6, 1.4, 0.60))
HORSE_AT = Vector((-4.6, 17.3, 0.0))
_d = (HORSE_AT - CAM)
_d.z = 0
_d.normalize()
ROPE_AT = CAM + _d * 5.2
ROPE_AT.z = 0.0


def trough(name, loc, rot):
    wood = C.M("oak", age="dark")
    parts = [C.box_mesh(name + "_B", (1.4, 0.5, 0.06), (0, 0, 0.18), wood),
             C.box_mesh(name + "_S1", (1.4, 0.05, 0.36), (0, 0.225, 0.36), wood),
             C.box_mesh(name + "_S2", (1.4, 0.05, 0.36), (0, -0.225, 0.36), wood),
             C.box_mesh(name + "_E1", (0.05, 0.5, 0.36), (0.675, 0, 0.36), wood),
             C.box_mesh(name + "_E2", (0.05, 0.5, 0.36), (-0.675, 0, 0.36), wood),
             C.box_mesh(name + "_L1", (0.12, 0.6, 0.16), (0.55, 0, 0.08), wood),
             C.box_mesh(name + "_L2", (0.12, 0.6, 0.16), (-0.55, 0, 0.08), wood),
             C.box_mesh(name + "_W", (1.3, 0.4, 0.01), (0, 0, 0.47), C.M("water"))]
    post = C.box_mesh(name + "_Post", (0.16, 0.16, 1.5), (0.95, 0.1, 0.75), C.M("oak", age="worn"))
    root = bpy.data.objects.new(name, None)
    C.link(root)
    for p in parts + [post]:
        p.parent = root
    root.location, root.rotation_euler = loc, (0, 0, rot)
    return root


def build():
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=EXPOSURE)
    P = CY.build(fine=(ROPE_AT.x - 3.0, ROPE_AT.x + 3.0, ROPE_AT.y - 3.0, ROPE_AT.y + 3.0))
    # the freed rope, slack in a loose heap
    rp = KP.broken_lead_rope("LeadRope", layout="curl", colour=(0.60, 0.50, 0.33))
    rp.location = ROPE_AT
    rp.rotation_euler = (0, 0, math.radians(35))
    # the stallion, side-on to the camera, head lowered
    hs = KF.horse("Stallion", coat="black", height=1.6, head_down=1.0)
    hs.location = HORSE_AT
    hs.rotation_euler = (0, 0, math.atan2(_d.x, -_d.y) if False else math.atan2(_d.y, _d.x) + math.pi / 2)
    # hay bale against the stable wall, trough at a post
    hb = KD.hay_bundle("HayBale", size=(0.9, 0.5, 0.45), salt=41)
    hb.location = (-10.3, 18.4, 0.0)
    trough("Trough", (0.4, 17.4, 0.0), math.radians(8))
    KD.hay_scatter("Hay", (-6.4, 17.8, 0), 1.0, 1200, salt=42, floor=0.012, thick=0.0018)
    KD.bucket("Bucket", salt=43).location = (1.6, 16.9, 0)
    # the east shed's shadow, just out of frame: darkens the calm bottom band
    g = CAM + _d * 0.6
    a = math.radians(SUN_TURN)
    sc = g + Vector((math.sin(a), math.cos(a), 0)) * 2.2
    sh = C.box_mesh("ShedShadow", (0.3, 14.0, 2.0), (0, 0, 0), C.M("dark"))
    sh.location = (sc.x, sc.y, 1.0)
    sh.rotation_euler = (0, 0, -a + math.pi / 2)
    sh.visible_camera = sh.visible_glossy = sh.visible_diffuse = False
    C.light("day", sun_turn=SUN_TURN)
    C.haze(0.0012, (0.90, 0.88, 0.84), 0.5, box=((-20, -30, 0), (20, 36, 30)))
    tgt = CAM + _d * 20.0
    tgt.z = CAM.z - math.tan(math.radians(3.0)) * 20.0
    return C.camera("long", tuple(CAM), tuple(tgt), focus=(ROPE_AT - CAM).length, fstop=2.8)


def main():
    C.parse_args()
    build()
    C.save_still("C1")
    C.write_log("s_c1")


main()
