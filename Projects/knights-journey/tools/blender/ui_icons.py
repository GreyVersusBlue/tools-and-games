"""Interface icons (ART.md 4.3, U02 and U03): shown at 18 to 24 px in the
game's dark top bar (#2b1f16), so the job is a bold, light silhouette, not
detail. Same models as the props, lit brighter and harder than the cutouts,
with a strong warm rim so the edge separates from the dark bar.

    blender -b --factory-startup -P scripts/ui_icons.py -- --preview --icon all
    blender -b --factory-startup -P scripts/ui_icons.py -- --final --icon satchel

U02 icon-satchel: the worn-travel-bag model, front on, flap closed, strap
arched above. U03 icon-book: a small closed book in dark red leather, a red
wax seal on the cover, the fore edge slightly open so the pages show as a
pale line.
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

FILL = 0.90


def _pts(root):
    bpy.context.view_layer.update()
    out = []
    for o in [root] + list(root.children_recursive):
        if o.type == "MESH":
            vs = list(o.data.vertices)
            for v in vs[::max(1, len(vs) // 600)]:
                out.append(o.matrix_world @ v.co)
    return out


def ortho_frame(root, down, heading):
    """Orthographic camera so the silhouette is clean and fills FILL."""
    pts = _pts(root)
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    tgt = (lo + hi) / 2
    cam = C.tilt_camera("long", tgt, 3.0, down, heading)
    cam.data.type = "ORTHO"
    s = bpy.context.scene
    cam.data.ortho_scale = 1.0
    for _ in range(3):
        bpy.context.view_layer.update()
        uv = [world_to_camera_view(s, cam, p) for p in pts]
        x0, x1 = min(u.x for u in uv), max(u.x for u in uv)
        y0, y1 = min(u.y for u in uv), max(u.y for u in uv)
        m = cam.matrix_world.to_3x3()
        cam.location += (m @ Vector((1, 0, 0))) * ((x0 + x1) / 2 - 0.5) * cam.data.ortho_scale
        cam.location += (m @ Vector((0, 1, 0))) * ((y0 + y1) / 2 - 0.5) * cam.data.ortho_scale
        cam.data.ortho_scale *= max(x1 - x0, y1 - y0) / FILL
    return cam


def lights(cam, size, key=1.0, matte_key=False):
    """A big soft key from the upper left front, a hard warm rim from
    behind on both sides, a bright fill: the icon must be light on dark."""
    s = bpy.context.scene
    w = bpy.data.worlds.new("World_icon")
    s.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.9, 0.86, 0.8, 1)
    bg.inputs["Strength"].default_value = 0.35
    m = cam.matrix_world.to_3x3()
    right, up, fwd = m @ Vector((1, 0, 0)), m @ Vector((0, 1, 0)), m @ Vector((0, 0, -1))

    def area(name, d, energy, sz, col):
        ld = bpy.data.lights.new(name, "AREA")
        ld.size = sz
        ld.energy = energy
        ld.color = col
        ob = bpy.data.objects.new(name, ld)
        C.link(ob)
        ob.location = d.normalized() * size * 4
        ob.rotation_euler = (-d.normalized()).to_track_quat("-Z", "Y").to_euler()
        return ob
    e = (size / 0.3) ** 2
    k = area("Key", -fwd + up * 0.8 - right * 0.7, 120 * e * key, size * 2.5, (1.0, 0.95, 0.88))
    if matte_key:
        # no broad sheen off the key: on red leather it reads pink at 18 px
        k.visible_glossy = False
    area("RimL", fwd * 1.2 - right * 1.0 + up * 0.5, 90 * e, size * 0.8, (1.0, 0.78, 0.50))
    area("RimR", fwd * 1.2 + right * 1.0 + up * 0.5, 90 * e, size * 0.8, (1.0, 0.78, 0.50))
    t = area("Top", up * 1.5 + fwd * 0.3, 50 * e, size * 1.5, (1.0, 0.92, 0.82))
    if matte_key:
        t.visible_glossy = False


def build_satchel():
    C.reset()
    C.setup_render(C.ICON_MASTER, C.ICON_MASTER, transparent=True, exposure=-0.5)
    bag = KP.worn_travel_bag("IconBag", strap="arched")
    # Devon's batch 3 note: faint at 18 px. Deep chestnut leather, a low,
    # thick strap (so the bag itself fills more of the square), a dark flap
    # over a lighter body and an oversized pale toggle.
    body, flap = C.M("worn_leather", tint=(0.62, 0.25, 0.07)), C.M("worn_leather", tint=(0.36, 0.13, 0.035))
    grow = {"IconBag_strap": 0.0085, "IconBag_body": 0.003, "IconBag_toggle": 0.005, "IconBag_thong": 0.002}
    for o in bag.children_recursive:
        if o.type != "MESH":
            continue
        n = o.name
        if n in ("IconBag_body", "IconBag_flap", "IconBag_strap") or "_tab" in n:
            o.data.materials.clear()
            o.data.materials.append(flap if n == "IconBag_flap" else body)
        if n == "IconBag_toggle":
            o.data.materials.clear()
            o.data.materials.append(C.M("bone"))
        if n == "IconBag_strap":
            for v in o.data.vertices:
                if v.co.z > 0.14:
                    v.co.z = 0.14 + (v.co.z - 0.14) * 0.62
        if n in grow:
            nr = [(v.co + v.normal * grow[n]) for v in o.data.vertices]
            for v, c in zip(o.data.vertices, nr):
                v.co = c
    cam = ortho_frame(bag, 6.0, 0.0)
    lights(cam, 0.36, key=1.0, matte_key=True)
    return cam


def build_book():
    C.reset()
    C.setup_render(C.ICON_MASTER, C.ICON_MASTER, transparent=True, exposure=-1.1)
    red = C.M("tack", tint=(0.70, 0.035, 0.022))
    bk = KP.book("IconBook", W=0.11, H=0.15, T=0.032, cover=red, tone=(0.95, 0.90, 0.78), board=0.0035,
                 fore_open=math.radians(6.0), salt=501, wear=0.6)
    seal = KP.wax_blob("IconSeal", 0.022, C.M("wax", colour=(0.95, 0.04, 0.02)), 502)
    seal.scale = (1.0, 1.0, 1.6)
    seal.location = (0.006, 0.0, 0.032 + 0.0050)
    root = KP.group("IconBookAll", [bk, seal])
    # the spine to the left, fore edge to the right, seen from above and a
    # little in front so the pale line of pages shows along the fore edge
    root.rotation_euler = (0, 0, math.radians(-8))
    cam = ortho_frame(root, 50.0, -34.0)
    lights(cam, 0.16, key=1.1, matte_key=True)
    return cam


ICONS = {"satchel": ("icon-satchel", build_satchel), "book": ("icon-book", build_book)}


def main():
    a = C.parse_args(lambda p: p.add_argument("--icon", default="all"))
    ids = list(ICONS) if a.icon == "all" else a.icon.split(",")
    for k in ids:
        name, fn = ICONS[k]
        fn()
        C.save_icon(name)
    C.write_log("ui_icons-" + a.icon)


main()
