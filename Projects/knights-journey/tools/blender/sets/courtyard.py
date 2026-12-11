"""Set: the courtyard of Blackthorn Castle.

Plan (metres, +Y is north, z = 0 is the cobbles):
  - the gatehouse closes the south side; its inner face is at y = 0 and its
    gate passage runs x -1.9..1.9, from y = -7 to 0, round arch springing
    at 3.2 m. The two studded oak gate leaves hang at the inner end and
    swing into the courtyard.
  - curtain walls: west inner face x = -15, east x = +15, north y = +30,
    9 m to the wall walk, merlons on the outer parapet.
  - the north range, its doors on the line y = 19, left to right as seen
    from the gate: the stable (x -12..-4), the kitchen with its tall
    chimney (x -2..6), and the stair tower with its round-arched stair door
    (x 8..13). The buildings run back to the north wall.
  - lean-to sheds against the west and east walls.

build() makes the bare set and returns a dict of the places scenes dress:
door positions, the wall-walk height, the gate, and the ground.
Scenes then add their own moment (bag, rope, wagon...).
"""
import math

import bpy
import bmesh
from mathutils import Vector

import common as C
import kit_arch as KA
import kit_dressing as KD
import kit_figures as KF
import kit_props as KP

WALL_H = 9.0
WALL_T = 3.0
X0, X1, Y1 = -15.0, 15.0, 30.0
GATE_W, GATE_SPRING = 3.8, 3.2
GH_H = 13.0


def _stone():
    return C.M("limestone", scale=0.32)


def _block(name, x0, x1, y0, y1, z0, z1, mat=None):
    return C.box_mesh(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
                      mat or _stone())


def ground(fine=None, salt=0):
    """Cobbles everywhere; fine=(x0, x1, y0, y1) adds a displaced patch of
    real cobble relief where the camera is close to the ground."""
    cob = C.M("cobbles", scale=0.42)
    g = C.box_mesh("Ground", (60, 70, 0.2), (0, 10, -0.1), cob)
    if fine:
        x0, x1, y0, y1 = fine
        nx = int((x1 - x0) / 0.012)
        ny = int((y1 - y0) / 0.012)
        bpy.ops.mesh.primitive_grid_add(x_subdivisions=nx, y_subdivisions=ny, size=1.0,
                                        location=((x0 + x1) / 2, (y0 + y1) / 2, 0.0))
        pt = bpy.context.active_object
        pt.name = "GroundFine"
        pt.scale = (x1 - x0, y1 - y0, 1)
        bpy.ops.object.transform_apply(location=True, scale=True)
        pt.data.materials.append(cob)
        tex = bpy.data.textures.new("CobDisp", "IMAGE")
        import os
        tex.image = bpy.data.images.load(os.path.join(C.TEX, "cobblestone_large_01",
                                                      "cobblestone_large_01_disp_2k.jpg"), check_existing=True)
        tex.image.colorspace_settings.name = "Non-Color"
        # match the material's box projection: object coords * 0.42 (one
        # texture tile = 1 / 0.42 m), so relief and colour line up
        m = pt.modifiers.new("Disp", "DISPLACE")
        m.texture = tex
        m.texture_coords = "GLOBAL"
        m.strength = 0.045
        m.mid_level = 0.75
        # displace maps texture coords -1..1 across the image, the material
        # maps 0..1 every 1/0.42 m: an empty scaled 1/0.84 and shifted half a
        # tile lines the relief up with the colour
        e = bpy.data.objects.new("CobMap", None)
        C.link(e)
        e.scale = (1 / 0.84, 1 / 0.84, 1)
        e.location = (0.5 / 0.42, 0.5 / 0.42, 0)
        m.texture_coords = "OBJECT"
        m.texture_coords_object = e
        tex.extension = "REPEAT"
        pt.data.shade_smooth()
        g.location.z = -0.012
    return g


def gatehouse():
    stone = _stone()
    parts = []
    # inner face: an arched panel in XZ at y = 0
    face = KA.arched_panel("GH_face", 12.0, GH_H, 1.0, [(6.0, GATE_W, GATE_SPRING)], stone)
    face.location = (-6.0, -0.5, 0)
    parts.append(face)
    for p in KA.soffits("GH_soffit", [(6.0, GATE_W, GATE_SPRING)], 7.0, C.M("ashlar", scale=0.5)):
        p.location = (-6.0, -3.5, 0)
        parts.append(p)
    # passage walls and the mass of the gatehouse above the passage
    parts.append(_block("GH_w", -6.0, -GATE_W / 2, -7.0, -1.0, 0, GH_H))
    parts.append(_block("GH_e", GATE_W / 2, 6.0, -7.0, -1.0, 0, GH_H))
    parts.append(_block("GH_top", -GATE_W / 2, GATE_W / 2, -7.0, -1.0, GATE_SPRING + GATE_W / 2, GH_H))
    # dressed-stone voussoirs round the arch on the courtyard face
    head = KA.arch_curve(0.0, GATE_W + 0.5, GATE_SPRING, "round", 15)
    for i in range(len(head) - 1):
        (xa, za), (xb, zb) = head[i], head[i + 1]
        cx, cz = (xa + xb) / 2, (za + zb) / 2
        v = C.box_mesh("GH_vous%d" % i, (0.62, 0.15, 0.55), (0, 0, 0), C.M("ashlar", scale=0.6))
        v.location = (cx, -0.02, cz + 0.1)
        v.rotation_euler = (0, -math.atan2(cz - GATE_SPRING, cx) + math.pi / 2, 0)
        parts.append(v)
    # merlons on the gatehouse top, and its two flanking turret masses
    parts += KA.merlons("GH_mer", -6.0, 6.0, GH_H, 0.7, stone, y=-0.4)
    return parts


def gate_leaves(open_deg=78.0):
    """The two gate leaves, hinged at the inner end of the passage, swung
    into the courtyard. Plain oak planks, iron straps and studs, no device."""
    out = []
    w, h = GATE_W / 2 - 0.02, GATE_SPRING + GATE_W / 2 - 0.15
    for s in (-1, 1):
        d = KD.plank_door("Gate%s" % ("W" if s < 0 else "E"), w, h, 0.12, kind="gate", straps=3, studs=True,
                          salt=7 + s, top="flat")
        # trim to the arch: crude but hidden by the swing
        d.location = (s * GATE_W / 2, 0.02, 0)
        # west leaf (hinge at -x) swings +open; east leaf mirrors it
        d.rotation_euler = (0, 0, math.radians(open_deg) if s < 0 else math.pi - math.radians(open_deg))
        out.append(d)
    return out


def curtain():
    stone = _stone()
    parts = []
    parts.append(_block("Wall_W", X0 - WALL_T, X0, -7.0, Y1 + WALL_T, 0, WALL_H))
    parts.append(_block("Wall_E", X1, X1 + WALL_T, -7.0, Y1 + WALL_T, 0, WALL_H))
    parts.append(_block("Wall_N", X0 - WALL_T, X1 + WALL_T, Y1, Y1 + WALL_T, 0, WALL_H))
    parts.append(_block("Wall_S_w", X0 - WALL_T, -6.0, -3.0, 0.0, 0, WALL_H))
    parts.append(_block("Wall_S_e", 6.0, X1 + WALL_T, -3.0, 0.0, 0, WALL_H))
    # outer parapets with merlons
    parts.append(_block("Par_N", X0 - WALL_T, X1 + WALL_T, Y1 + WALL_T - 0.5, Y1 + WALL_T, WALL_H, WALL_H + 1.0))
    parts += KA.merlons("Mer_N", X0 - WALL_T, X1 + WALL_T, WALL_H + 1.0, 0.5, stone, y=Y1 + WALL_T - 0.25)
    parts.append(_block("Par_W", X0 - WALL_T, X0 - WALL_T + 0.5, -3.0, Y1 + WALL_T, WALL_H, WALL_H + 1.0))
    parts += KA.merlons("Mer_W", -3.0, Y1 + WALL_T, WALL_H + 1.0, 0.5, stone, y=X0 - WALL_T + 0.25, axis="Y")
    parts.append(_block("Par_E", X1 + WALL_T - 0.5, X1 + WALL_T, -3.0, Y1 + WALL_T, WALL_H, WALL_H + 1.0))
    parts += KA.merlons("Mer_E", -3.0, Y1 + WALL_T, WALL_H + 1.0, 0.5, stone, y=X1 + WALL_T - 0.25, axis="Y")
    # corner towers rising above the walls
    for (x, y) in ((X0 - 1.5, Y1 + 1.5), (X1 + 1.5, Y1 + 1.5)):
        parts += KA.tower("Tw%d" % int(x), 6.5, 6.5, 15.0, stone, loc=(x, y, 0))
    return parts


def _roof(name, x0, x1, y_low, y_high, z_low, z_high, mat, over=0.4):
    """A lean-to roof plane sloping up from y_low (eaves) to y_high."""
    t = 0.18
    L = math.hypot(y_high - y_low, z_high - z_low)
    ang = math.atan2(z_high - z_low, y_high - y_low)
    ob = C.box_mesh(name, (x1 - x0 + 2 * over, L + over, t), (0, 0, 0), mat)
    ob.location = ((x0 + x1) / 2, (y_low + y_high) / 2 - over / 2 * math.cos(ang),
                   (z_low + z_high) / 2 - over / 2 * math.sin(ang) + t / 2)
    ob.rotation_euler = (ang * (1 if y_high > y_low else -1), 0, 0)
    return ob


def north_range(face_y=19.0):
    """Stable, kitchen and stair tower against the north wall. Returns the
    door positions (centre of each sill, on the building face)."""
    stone = _stone()
    thatch = C.M("thatch", scale=0.5)
    parts, P = [], {}
    # stable: low, long, a thatched lean-to roof up to the curtain wall
    sx0, sx1 = -12.5, -3.5
    st_door = (-8.0, 2.4, 2.6)     # centre x, width, height
    face = KA.wall_with_opening("Stable_face", sx1 - sx0, 3.6, 0.6,
                                (st_door[0] - st_door[1] / 2 - sx0, 0.0, st_door[0] + st_door[1] / 2 - sx0, st_door[2]),
                                stone, axis="X")
    for p in face:
        p.location = (sx0, face_y, 0)
    parts += face
    parts.append(_block("Stable_lintel", st_door[0] - st_door[1] / 2 - 0.2, st_door[0] + st_door[1] / 2 + 0.2,
                        face_y - 0.36, face_y - 0.28, st_door[2], st_door[2] + 0.28, C.M("oak", age="dark")))
    parts.append(_block("Stable_end", sx0 - 0.6, sx0, face_y - 0.3, Y1, 0, 3.6))
    parts.append(_block("Stable_end2", sx1, sx1 + 0.6, face_y - 0.3, Y1, 0, 3.6))
    parts.append(_roof("Stable_roof", sx0, sx1 + 0.6, face_y - 0.6, Y1, 3.5, 6.6, thatch))
    # dark interior box so the open half-door reads as a deep stable
    parts.append(_block("Stable_in", sx0, sx1, face_y + 0.4, Y1 - 0.01, 0, 3.6, C.M("dark", colour=(0.02, 0.016, 0.012))))
    # split stable door: lower half shut, upper half swung open
    lw = st_door[1] / 2
    low = KD.plank_door("StableDoorL", lw, 1.25, 0.06, kind="old", straps=2)
    low.location = (st_door[0] - lw, face_y - 0.02, 0)
    low2 = KD.plank_door("StableDoorL2", lw, 1.25, 0.06, kind="old", straps=2)
    low2.location = (st_door[0] + lw, face_y - 0.02, 0)
    low2.rotation_euler = (0, 0, math.radians(180 - 35))
    up = KD.plank_door("StableDoorU", lw, 1.25, 0.06, kind="old", straps=2)
    up.location = (st_door[0] - lw, face_y - 0.02, 1.3)
    up.rotation_euler = (0, 0, math.radians(-100))
    parts += [low, low2, up]
    P["stable"] = Vector((st_door[0], face_y - 0.3, 0))

    # kitchen: taller, a big chimney stack through the roof
    kx0, kx1 = -2.0, 6.0
    kd = (2.0, 1.2, 2.2)
    face = KA.wall_with_opening("Kitchen_face", kx1 - kx0, 5.2, 0.7,
                                (kd[0] - kd[1] / 2 - kx0, 0.0, kd[0] + kd[1] / 2 - kx0, kd[2]), stone, axis="X")
    for p in face:
        p.location = (kx0, face_y + 0.4, 0)
    parts += face
    parts.append(_block("Kitchen_lintel", kd[0] - kd[1] / 2 - 0.25, kd[0] + kd[1] / 2 + 0.25, face_y + 0.02, face_y + 0.06,
                        kd[2], kd[2] + 0.35, C.M("ashlar", scale=0.6)))
    parts.append(_block("Kitchen_in", kx0, kx1, face_y + 0.8, Y1 - 0.01, 0, 5.2, C.M("dark", colour=(0.03, 0.02, 0.015))))
    parts.append(_roof("Kitchen_roof", kx0, kx1, face_y - 0.2, Y1, 5.1, 8.2, C.M("planks", kind="weathered", scale=0.4,
                                                                                       val=0.7)))
    parts.append(_block("Kitchen_chim", 3.7, 5.3, face_y + 2.0, face_y + 3.4, 0, 11.2))
    parts.append(_block("Kitchen_chimcap", 3.55, 5.45, face_y + 1.85, face_y + 3.55, 11.2, 11.5, C.M("ashlar", scale=0.6)))
    kdoor = KD.plank_door("KitchenDoor", kd[1], kd[2], 0.06, kind="old", straps=2)
    kdoor.location = (kd[0] - kd[1] / 2, face_y + 0.06, 0)
    kdoor.rotation_euler = (0, 0, math.radians(-62))
    parts.append(kdoor)
    P["kitchen"] = Vector((kd[0], face_y, 0))
    P["chimney_top"] = Vector((4.5, face_y + 2.7, 11.5))

    # stair tower: a square tower with a round-arched door and a spiral stair inside
    tx0, tx1 = 7.4, 11.6
    ta = (9.1, 1.4, 2.0)           # centre x, span, spring
    tf = KA.arched_panel("Tower_face", tx1 - tx0, 12.0, 1.0, [(ta[0] - tx0, ta[1], ta[2])], stone)
    tf.location = (tx0, face_y - 0.5, 0)
    parts.append(tf)
    for p in KA.soffits("Tower_soffit", [(ta[0] - tx0, ta[1], ta[2])], 1.0, C.M("ashlar", scale=0.6)):
        p.location = (tx0, face_y - 0.5, 0)
        parts.append(p)
    parts.append(_block("Tower_body", tx0, tx1, face_y, Y1, 0, 12.0))
    parts += KA.merlons("Tower_mer", tx0, tx1, 12.0, 0.5, stone, y=face_y - 0.75)
    # a lower lean-to fills the corner east of the tower
    parts.append(_block("East_range", tx1, X1, face_y + 1.5, Y1, 0, 4.2))
    parts.append(_roof("East_roof", tx1, X1, face_y + 1.2, Y1, 4.1, 6.5, C.M("thatch", scale=0.5), over=0.3))
    # inside the arch: a dark stair turning up out of sight
    parts.append(_block("Tower_in", ta[0] - 1.2, ta[0] + 1.2, face_y - 0.01, face_y + 2.2, 0, 4.5,
                        C.M("dark", colour=(0.02, 0.018, 0.015))))
    for k in range(6):
        stp = C.box_mesh("Step%d" % k, (1.1, 0.30, 0.18), (0, 0, 0), C.M("ashlar", scale=0.8))
        a = math.radians(-30 + k * 28)
        stp.location = (ta[0] + 0.45 * math.sin(a), face_y + 0.55 + 0.35 * (1 - math.cos(a)), 0.09 + k * 0.18)
        stp.rotation_euler = (0, 0, a)
        parts.append(stp)
    P["stair"] = Vector((ta[0], face_y - 1.0, 0))
    P["stair_peg"] = Vector((ta[0] + ta[1] / 2 + 0.55, face_y - 1.0, 1.75))
    # the curtain wall face behind the range between buildings
    parts.append(_block("Gap_k_t", kx1, tx0, face_y + 2.0, Y1, 0, 4.0))
    parts.append(_block("Gap_s_k", sx1 + 0.6, kx0, face_y + 2.0, Y1, 0, 4.0))
    return parts, P


def sheds():
    """Lean-to sheds along the west and east walls."""
    parts = []
    stone = _stone()
    wood = C.M("planks", kind="weathered", scale=0.5)
    for side in (-1, 1):
        x_wall = X0 if side < 0 else X1
        x_front = x_wall - side * 4.0
        for k, y in enumerate((6.0, 11.0, 16.0, 21.0)):
            post = C.box_mesh("Post%d_%d" % (side, k), (0.25, 0.25, 3.0), (x_front, y, 1.5), C.M("oak", age="dark"))
            parts.append(post)
        parts.append(C.box_mesh("Beam%d" % side, (0.25, 16.0, 0.3), (x_front, 13.5, 3.05), C.M("oak", age="dark")))
        roof = C.box_mesh("ShedRoof%d" % side, (4.6, 16.4, 0.15), (0, 0, 0), wood)
        roof.location = ((x_wall + x_front) / 2, 13.5, 3.75)
        roof.rotation_euler = (0, side * math.radians(-16), 0)
        parts.append(roof)
    return parts


def guards(cam, spots):
    """Small helmeted figures on the wall walk, seen from below. spots:
    list of (x, y, rot_z). Each is guarded to stay under 8% of the frame."""
    out = []
    for i, (x, y, rz) in enumerate(spots):
        f = KF.cloaked_figure("Guard%d" % i, C.M("wool", colour=(0.10, 0.09, 0.08)), 1.72, helmet=True)
        KF.place(f, (x, y, WALL_H), rz, cam)
        out.append(f)
    return out


def walk_floor():
    """The wall-walk surface (so guards stand on something)."""
    return [_block("Walk_N", X0 - WALL_T, X1 + WALL_T, Y1, Y1 + WALL_T - 0.5, WALL_H - 0.2, WALL_H)]


def build(fine=None):
    g = ground(fine)
    parts = gatehouse() + curtain() + walk_floor() + sheds()
    nr, P = north_range()
    parts += nr
    P["ground"] = g
    P["wall_h"] = WALL_H
    return P
