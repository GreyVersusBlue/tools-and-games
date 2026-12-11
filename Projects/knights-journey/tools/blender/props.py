"""Prop cutouts (ART.md 4.2): one object, three-quarter view from slightly
above, on transparency with its own soft contact shadow, a soft key from
the upper left and a faint warm rim. The object fills about 70% of the
square.

    blender -b --factory-startup -P scripts/props.py -- --preview --prop worn-travel-bag
    blender -b --factory-startup -P scripts/props.py -- --final --prop all

The model comes from kit_props, the same one the scene stills use. One
script serves every prop so the lighting and framing stay identical.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

import common as C
import kit_props as KP

EXPOSURE = -0.5
FILL = 0.70          # object's larger extent as a fraction of the frame
DOWN = 32.0          # camera pitch, degrees below horizontal
HEADING = -28.0      # camera swings round to the left: three-quarter view


def _bag():
    return KP.worn_travel_bag(strap="slack")


def _rope():
    return KP.broken_lead_rope(layout="curl")


def _ladle():
    ob = KP.golden_ladle()
    # laid down as it would be: on the back of its bowl, the handle sloping
    # down to the hook. The bowl tips toward the camera and shows its depth.
    ob.rotation_euler = (0, math.radians(40), math.radians(-35))
    bpy.context.view_layer.update()
    low = min(p.z for p in _world_points(ob))
    ob.location.z -= low
    return ob


def _medallion():
    ob = KP.silver_medallion()
    ob.rotation_euler = (0, 0, math.radians(-20))
    return ob


PROPS = {
    "worn-travel-bag": dict(build=_bag, heading=-30.0, down=24.0),
    "broken-lead-rope": dict(build=_rope, heading=-20.0, down=48.0),
    "golden-ladle": dict(build=_ladle, heading=-24.0, down=30.0),
    "silver-medallion": dict(build=_medallion, heading=-12.0, down=55.0),
}
BATCH1 = list(PROPS)


def _world_points(root):
    pts = []
    obs = [root] + list(root.children_recursive)
    bpy.context.view_layer.update()
    for o in obs:
        if o.type != "MESH":
            continue
        vs = list(o.data.vertices)
        for v in vs[::max(1, len(vs) // 400)]:
            pts.append(o.matrix_world @ v.co)
    return pts


def frame(root, heading, down):
    """Aim the camera so the object fills FILL of the square, centred."""
    pts = _world_points(root)
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    target = (lo + hi) / 2
    dist = (hi - lo).length * 2.2
    cam = C.tilt_camera("long", target, dist, down, heading, fstop=11.0)
    s = bpy.context.scene
    for _ in range(4):
        bpy.context.view_layer.update()
        uv = [world_to_camera_view(s, cam, p) for p in pts]
        x0, x1 = min(u.x for u in uv), max(u.x for u in uv)
        y0, y1 = min(u.y for u in uv), max(u.y for u in uv)
        ext = max(x1 - x0, y1 - y0)
        # recentre: shift the target by the offset of the projected centre
        cx, cy = (x0 + x1) / 2 - 0.5, (y0 + y1) / 2 - 0.5
        m = cam.matrix_world.to_3x3()
        right, upv = m @ Vector((1, 0, 0)), m @ Vector((0, 1, 0))
        fw = 2 * dist * math.tan(cam.data.angle / 2)
        target = target + right * cx * fw + upv * cy * fw
        dist *= ext / FILL
        bpy.data.objects.remove(cam)
        cam = C.tilt_camera("long", target, dist, down, heading, fstop=11.0)
    cam.data.dof.focus_distance = dist
    return cam


def build(pid):
    C.reset()
    C.setup_render(C.CUTOUT_MASTER, C.CUTOUT_MASTER, transparent=True, exposure=EXPOSURE)
    P = PROPS[pid]
    root = P["build"]()
    cam = frame(root, P["heading"], P["down"])
    # soft key from the upper left of the picture, faint warm rim from behind right
    cm = cam.matrix_world.to_3x3()
    left = -(cm @ Vector((1, 0, 0)))
    back = -(cm @ Vector((0, 0, -1)))
    back.z = 0
    back.normalize()
    left.z = 0
    left.normalize()
    pts = _world_points(root)
    size = max((max(p[i] for p in pts) - min(p[i] for p in pts)) for i in range(3))
    ctr = sum(pts, Vector()) / len(pts)
    key_dir = (left * 0.75 - back * 0.45 + Vector((0, 0, 1.15))).normalized()
    C.window_light(az=math.degrees(math.atan2(key_dir.x, key_dir.y)),
                   elev=math.degrees(math.asin(key_dir.z)), dist=size * 4.0,
                   size=(size * 2.4, size * 1.8), energy=70.0 * (size / 0.3) ** 2, fill=0.16,
                   fill_col=(0.90, 0.88, 0.84))
    k = bpy.data.objects["Window"]
    k.location += ctr
    rim = bpy.data.lights.new("Rim", "AREA")
    rim.size = size * 1.2
    rim.energy = 25.0 * (size / 0.3) ** 2
    rim.color = (1.0, 0.80, 0.55)
    ro = bpy.data.objects.new("Rim", rim)
    C.link(ro)
    rd = (back * 1.0 - left * 0.5 + Vector((0, 0, 0.55))).normalized()
    ro.location = ctr + rd * size * 3.0
    ro.rotation_euler = (-rd).to_track_quat("-Z", "Y").to_euler()
    C.shadow_catcher(size * 8, 0.0)
    return cam


def main():
    a = C.parse_args(lambda p: p.add_argument("--prop", default="all"))
    ids = BATCH1 if a.prop == "all" else a.prop.split(",")
    for pid in ids:
        build(pid)
        C.save_cutout(pid)
    C.write_log("props-" + ("batch1" if a.prop == "all" else a.prop))


main()
