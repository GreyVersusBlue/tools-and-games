"""School furniture kit built from primitives (things Poly Haven doesn't have)."""
from lib import *
from lib import _nodes

def G(name, loc=(0, 0, 0), rot=0.0):
    e = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(e)
    e.location = loc; e.rotation_euler[2] = math.radians(rot)
    return e

# ---------- common materials
def M():
    return dict(
        steel=flat("Steel", (0.62, 0.63, 0.64), rough=0.28, metal=1.0),
        brushed=flat("Brushed", (0.7, 0.7, 0.7), rough=0.35, metal=1.0),
        chrome=flat("Chrome", (0.9, 0.9, 0.9), rough=0.08, metal=1.0),
        brass=flat("Brass", (0.85, 0.62, 0.28), rough=0.25, metal=1.0),
        gold=flat("Gold", (1.0, 0.72, 0.3), rough=0.18, metal=1.0),
        rubber=flat("Rubber", (0.04, 0.04, 0.04), rough=0.7),
        black=flat("BlackPlastic", (0.02, 0.02, 0.02), rough=0.35),
        white=flat("WhitePaint", (0.85, 0.85, 0.83), rough=0.45),
        offwhite=flat("OffWhite", (0.78, 0.76, 0.7), rough=0.5),
        glass=glass(),
        wood=pbr("wood_table", 1.0, rough_mul=0.8, name="DoorWood"),
        darkwood=pbr("wood_table", 1.0, rough_mul=0.7, hue_shift=(0.5, 1.0, 0.55), name="DarkWood"),
        cove=flat("Cove", (0.08, 0.075, 0.07), rough=0.6),
        red=flat("SignRed", (0.6, 0.04, 0.03), rough=0.4),
    )

def baseboards(W, D, mat=None, h=0.1, skip_back=False):
    mat = mat or flat("Cove", (0.08, 0.075, 0.07), rough=0.6)
    if not skip_back: box("Cove", (W, 0.012, h), (0, D - 0.006, 0), mat)
    box("Cove", (0.012, D + 3, h), (-W / 2 + 0.006, D / 2 - 1.5, 0), mat)
    box("Cove", (0.012, D + 3, h), (W / 2 - 0.006, D / 2 - 1.5, 0), mat)

def door(name, label, loc, rot=0.0, w=0.95, h=2.13, slab=None, frame=None, plate=True, lite=True, dark=False, double=False, plate_text_size=0.055, plate_mat=None):
    """Door set into a wall face. loc = base centre on the wall surface; local -y faces the room."""
    m = M()
    g = G(name, loc, rot)
    frame = frame or flat("DoorFrame", (0.36, 0.37, 0.38), rough=0.35, metal=0.6)
    if dark:
        slab = slab or flat("BoilerDoor", (0.24, 0.25, 0.26), rough=0.45, metal=0.5)
    slab = slab or m["wood"]
    tw = 0.06
    box(name + "_jambL", (tw, 0.06, h + tw), (-w / 2 - tw / 2, -0.03, 0), frame, parent=g)
    box(name + "_jambR", (tw, 0.06, h + tw), (w / 2 + tw / 2, -0.03, 0), frame, parent=g)
    box(name + "_head", (w + 2 * tw, 0.06, tw), (0, -0.03, h), frame, parent=g)
    leaves = [(-w / 4, w / 2), (w / 4, w / 2)] if double else [(0, w)]
    for i, (cx, lw) in enumerate(leaves):
        box(name + f"_slab{i}", (lw - 0.006, 0.045, h - 0.01), (cx, -0.02, 0.005), slab, parent=g)
        if lite:
            lx = cx + (-lw * 0.18 if not double else 0)
            box(name + f"_lite{i}", (0.13, 0.05, 0.62), (lx, -0.021, 1.25), flat("LiteFrame", (0.2, 0.2, 0.2), rough=0.4), parent=g)
            box(name + f"_glass{i}", (0.1, 0.052, 0.58), (lx, -0.022, 1.27), flat("WiredGlass", (0.55, 0.62, 0.62), rough=0.05, metal=0.2), parent=g)
        hx = cx + (lw / 2 - 0.1) * (1 if i == 0 and not double else (-1 if i == 0 else 1))
        if double:
            box(name + f"_bar{i}", (lw * 0.75, 0.05, 0.05), (cx, -0.06, 0.98), m["brushed"], parent=g)
        else:
            cyl(name + "_rose", 0.03, 0.02, (hx, -0.045, 0.98), m["brushed"], rot=(90, 0, 0), parent=g)
            box(name + "_lever", (0.13, 0.025, 0.02), (hx - 0.055, -0.07, 0.97), m["brushed"], parent=g)
        box(name + f"_kick{i}", (lw - 0.06, 0.05, 0.25), (cx, -0.021, 0.02), m["brushed"], parent=g)
    if plate and label:
        pm = plate_mat or flat("PlateBlue", (0.07, 0.16, 0.3), rough=0.35)
        tm = flat("PlateText", (0.95, 0.95, 0.92), rough=0.4)
        if dark:
            pm = flat("PlateRed", (0.6, 0.05, 0.04), rough=0.35)
        tw_est = max(0.26, len(label) * plate_text_size * 0.62 + 0.08)
        py = 1.72 if not double else 2.0
        box(name + "_plate", (tw_est, 0.012, 0.13), (0, -0.07 if not double else -0.065, py - 0.065), pm, bevel=0.004, parent=g)
        text(name + "_ptext", label, (0, -0.0775 if not double else -0.0725, py), size=plate_text_size, mat=tm, font=FONT_SANS_BOLD, parent=g)
    return g

def lockers(name, n, loc, rot=0.0, color=(0.2, 0.32, 0.42), h=1.83, lw=0.305, depth=0.38, number0=1130, two_tier=False):
    g = G(name, loc, rot)
    paint = flat("LockerPaint_%s" % (color,), color, rough=0.32, metal=0.55, coat=0.3)
    vent = flat("LockerVent", tuple(c * 0.25 for c in color), rough=0.6)
    hm = flat("Brushed", (0.7, 0.7, 0.7), rough=0.35, metal=1.0)
    nm = flat("LockerNum", (0.8, 0.78, 0.7), rough=0.4, metal=0.8)
    box(name + "_body", (n * lw, depth, h), (0, depth / 2, 0.1), paint, parent=g)
    box(name + "_base", (n * lw, depth - 0.04, 0.1), (0, depth / 2 + 0.02, 0), flat("Cove", (0.08, 0.075, 0.07), rough=0.6), parent=g)
    for i in range(n):
        x = -n * lw / 2 + lw * (i + 0.5)
        box(name + f"_door{i}", (lw - 0.012, 0.012, h - 0.04), (x, -0.006, 0.12), paint, bevel=0.003, parent=g)
        for k in range(5):
            box(name + f"_v{i}{k}", (lw * 0.55, 0.004, 0.012), (x, -0.013, 0.2 + k * 0.03), vent, parent=g)
            box(name + f"_vt{i}{k}", (lw * 0.55, 0.004, 0.012), (x, -0.013, h - 0.12 + k * 0.02), vent, parent=g)
        box(name + f"_h{i}", (0.03, 0.03, 0.16), (x + lw * 0.3, -0.025, 1.0), hm, parent=g)
        text(name + f"_n{i}", str(number0 + i), (x, -0.0135, h - 0.2), size=0.04, mat=nm, font=FONT_SANS_BOLD, parent=g)
    return g

def cup(name, loc, s=1.0, mat=None, parent=None):
    mat = mat or flat("Gold", (1.0, 0.72, 0.3), rough=0.18, metal=1.0)
    base = flat("TrophyBase", (0.08, 0.06, 0.05), rough=0.3)
    obs = [box(name + "_b", (0.09 * s, 0.09 * s, 0.05 * s), loc, base, parent=parent),
           cyl(name + "_st", 0.012 * s, 0.07 * s, (loc[0], loc[1], loc[2] + 0.05 * s), mat, parent=parent),
           cyl(name + "_c", 0.022 * s, 0.09 * s, (loc[0], loc[1], loc[2] + 0.12 * s), mat, r2=0.05 * s, parent=parent)]
    return obs

def figure_trophy(name, loc, s=1.0, parent=None):
    gold = flat("Gold", (1.0, 0.72, 0.3), rough=0.18, metal=1.0)
    base = flat("TrophyBaseW", (0.85, 0.85, 0.8), rough=0.2)
    box(name + "_b", (0.07 * s, 0.07 * s, 0.06 * s), loc, base, parent=parent)
    box(name + "_col", (0.04 * s, 0.04 * s, 0.12 * s), (loc[0], loc[1], loc[2] + 0.06 * s), flat("TrophyBlue", (0.1, 0.2, 0.6), rough=0.15, metal=0.8), parent=parent)
    sphere(name + "_ball", 0.025 * s, (loc[0], loc[1], loc[2] + 0.21 * s), gold, parent=parent)

def picture(name, img, w, h, loc, rot=0.0, frame_mat=None, frame=0.025, depth=0.02, emit=0.0, parent=None, glass_cover=False):
    """Framed flat image hung on a wall facing -y (local)."""
    g = G(name, loc, rot)
    if parent: g.parent = parent
    if frame:
        fm = frame_mat or flat("FrameBlack", (0.03, 0.03, 0.03), rough=0.4)
        box(name + "_fr", (w + 2 * frame, depth, h + 2 * frame), (0, -depth / 2, -h / 2 - frame), fm, parent=g)
    p = plane(name + "_img", w, h, (0, -depth - 0.001, 0), image_mat(os.path.join(TEX, img), emit=emit, alpha=False), parent=g)
    return g

def sheet(name, img, w, h, loc, rot=0.0, tilt=0.0, parent=None, emit=0.0):
    """Unframed paper/poster (alpha allowed) facing local -y."""
    g = G(name, loc, rot)
    if parent: g.parent = parent
    p = plane(name + "_img", w, h, (0, -0.003, 0), image_mat(os.path.join(TEX, img), emit=emit), parent=g)
    p.rotation_euler[1] = math.radians(tilt)
    return g

def corkboard(name, w, h, loc, rot=0.0, sheets=(), frame_mat=None):
    """sheets: (img, w, h, x, z, tilt)"""
    g = G(name, loc, rot)
    fm = frame_mat or flat("CorkFrame", (0.42, 0.3, 0.18), rough=0.45)
    cork = tex_mat("Cork", "cork.png", scale=0.6, rough=0.85, bump_png="cork.png", bump=0.25)
    box(name + "_fr", (w + 0.06, 0.03, h + 0.06), (0, -0.015, -0.03), fm, parent=g)
    box(name + "_cork", (w, 0.032, h), (0, -0.017, 0), cork, parent=g)
    for i, (img, sw, sh, x, z, tilt) in enumerate(sheets):
        s = plane(f"{name}_s{i}", sw, sh, (x, -0.035 - i * 0.0008, z + h / 2), image_mat(os.path.join(TEX, img), rough=0.7), parent=g)
        s.rotation_euler[1] = math.radians(tilt)
        cyl(f"{name}_pin{i}", 0.007, 0.012, (x, -0.04 - i * 0.0008, z + h / 2 + sh / 2 - 0.02), flat("PinRed", (0.7, 0.05, 0.05), rough=0.3), rot=(90, 0, 0), parent=g)
    return g

def water_fountain(name, loc, rot=0.0):
    m = M(); g = G(name, loc, rot)
    box(name + "_body", (0.45, 0.4, 0.28), (0, -0.2, 0.75), m["brushed"], bevel=0.02, parent=g)
    box(name + "_basin", (0.36, 0.3, 0.02), (0, -0.22, 1.02), flat("Basin", (0.5, 0.5, 0.5), rough=0.2, metal=1.0), parent=g)
    cyl(name + "_spout", 0.012, 0.05, (0.08, -0.12, 1.02), m["chrome"], parent=g)
    box(name + "_btn", (0.06, 0.02, 0.06), (0, -0.405, 0.88), m["chrome"], parent=g)
    box(name + "_back", (0.5, 0.02, 0.45), (0, -0.01, 0.7), m["brushed"], parent=g)
    return g

def exit_sign(name, loc, rot=0.0):
    g = G(name, loc, rot)
    box(name + "_box", (0.32, 0.06, 0.2), (0, -0.03, 0), flat("ExitBox", (0.9, 0.9, 0.88), rough=0.4), parent=g)
    text(name + "_t", "EXIT", (0, -0.0605, 0.1), size=0.11, mat=flat("ExitRed", (1, 0.05, 0.03), emit=(1, 0.05, 0.02), emit_strength=6), font=FONT_SANS_BOLD, parent=g)
    return g

def table(name, w, d, h, loc, rot=0.0, top=None, legs=None, top_th=0.035, leg_r=0.022):
    g = G(name, loc, rot)
    top = top or flat("Laminate", (0.75, 0.72, 0.66), rough=0.35)
    legs = legs or flat("Steel", (0.62, 0.63, 0.64), rough=0.28, metal=1.0)
    box(name + "_top", (w, d, top_th), (0, 0, h - top_th), top, bevel=0.004, parent=g)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(name + "_leg", leg_r, h - top_th, (sx * (w / 2 - 0.06), sy * (d / 2 - 0.06), 0), legs, parent=g)
    return g

def shelf_unit(name, w, d, h, loc, rot=0.0, n=5, mat=None, books=True, seed=1, book_fill=0.92):
    """Open bookcase with procedurally coloured books."""
    random.seed(seed)
    g = G(name, loc, rot)
    mat = mat or pbr("wood_table", 1.0, rough_mul=0.8, name="ShelfWood")
    th = 0.025
    box(name + "_L", (th, d, h), (-w / 2 + th / 2, 0, 0), mat, parent=g)
    box(name + "_R", (th, d, h), (w / 2 - th / 2, 0, 0), mat, parent=g)
    box(name + "_B", (w, 0.01, h), (0, d / 2 - 0.005, 0), mat, parent=g)
    box(name + "_T", (w, d, th), (0, 0, h - th), mat, parent=g)
    cols = [(0.5, 0.08, 0.06), (0.1, 0.22, 0.45), (0.12, 0.35, 0.18), (0.75, 0.6, 0.25), (0.35, 0.18, 0.4), (0.8, 0.78, 0.7),
            (0.05, 0.05, 0.06), (0.6, 0.3, 0.1), (0.15, 0.4, 0.5), (0.7, 0.2, 0.25)]
    bmats = [flat(f"Book{i}", c, rough=0.55) for i, c in enumerate(cols)]
    sh = (h - th) / n
    for k in range(n):
        z = k * sh
        box(name + f"_s{k}", (w - 2 * th, d, th), (0, 0, z), mat, parent=g)
        if not books: continue
        x = -w / 2 + th + 0.01
        while x < w / 2 - th - 0.05:
            bw = random.uniform(0.018, 0.045); bh = random.uniform(0.6, 0.9) * (sh - th - 0.02); bd = random.uniform(0.6, 0.9) * d
            if random.random() > book_fill: x += bw * 1.5; continue
            ob = box(name + "_bk", (bw, bd, bh), (x + bw / 2, -d / 2 + bd / 2 + 0.01, z + th), random.choice(bmats), parent=g)
            if random.random() < 0.08: ob.rotation_euler[1] = math.radians(random.uniform(8, 16))
            x += bw + 0.002
    return g

def chalkboard(name, w, h, loc, rot=0.0, img=None, green=True):
    g = G(name, loc, rot)
    fm = flat("ChalkFrame", (0.6, 0.6, 0.6), rough=0.35, metal=0.8)
    board = flat("Chalkboard", (0.06, 0.13, 0.1) if green else (0.03, 0.03, 0.03), rough=0.9)
    box(name + "_fr", (w + 0.06, 0.03, h + 0.06), (0, -0.015, -0.03), fm, parent=g)
    box(name + "_bd", (w, 0.032, h), (0, -0.016, 0), board, parent=g)
    box(name + "_tray", (w, 0.06, 0.02), (0, -0.05, -0.04), fm, parent=g)
    if img:
        plane(name + "_txt", w * 0.96, h * 0.92, (0, -0.0335, h / 2), image_mat(os.path.join(TEX, img), rough=0.9), parent=g)
    return g

def window(name, w, h, loc, rot=0.0, sill_depth=0.18, frame_mat=None, mullions=(2, 2), blinds=False):
    """Window frame + glass to sit in a wall opening; loc = bottom centre at the wall's room face."""
    g = G(name, loc, rot)
    fm = frame_mat or flat("WinFrame", (0.75, 0.76, 0.76), rough=0.35, metal=0.6)
    t = 0.05
    box(name + "_b", (w, 0.12, t), (0, 0.04, 0), fm, parent=g)
    box(name + "_t", (w, 0.12, t), (0, 0.04, h - t), fm, parent=g)
    box(name + "_l", (t, 0.12, h), (-w / 2 + t / 2, 0.04, 0), fm, parent=g)
    box(name + "_r", (t, 0.12, h), (w / 2 - t / 2, 0.04, 0), fm, parent=g)
    for i in range(1, mullions[0]):
        box(name + "_mv", (0.035, 0.1, h), (-w / 2 + w * i / mullions[0], 0.04, 0), fm, parent=g)
    for j in range(1, mullions[1]):
        box(name + "_mh", (w, 0.1, 0.035), (0, 0.04, h * j / mullions[1]), fm, parent=g)
    gl = box(name + "_glass", (w, 0.006, h), (0, 0.06, 0), flat("WinGlass", (0.95, 0.97, 0.98), rough=0.0, transmission=1.0, ior=1.05), parent=g)
    gl.visible_shadow = False
    box(name + "_sill", (w + 0.1, sill_depth, 0.03), (0, -sill_depth / 2 + 0.01, -0.03), flat("Sill", (0.8, 0.78, 0.74), rough=0.3), parent=g)
    return g

def outdoor_backdrop(name, w, h, loc, rot=0.0, img="outdoor.png", strength=3.0):
    """Emissive photo/painting plane behind windows."""
    g = G(name, loc, rot)
    p = plane(name, w, h, (0, 0, h / 2), image_mat(os.path.join(TEX, img), emit=strength, alpha=False, rough=1), parent=g)
    p.visible_shadow = False
    return g

def mug(name, loc, color=(0.9, 0.9, 0.88), parent=None, s=1.0):
    m = flat("Mug%s" % (color,), color, rough=0.15)
    o1 = cyl(name, 0.042 * s, 0.1 * s, loc, m, parent=parent)
    me = bpy.data.meshes.new(name + "_h"); bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=16, radius=0.03 * s)
    bm.to_mesh(me); bm.free()
    h = bpy.data.objects.new(name + "_h", me); bpy.context.collection.objects.link(h)
    h.location = (loc[0] + 0.045 * s, loc[1], loc[2] + 0.05 * s); h.rotation_euler = (math.radians(90), 0, 0)
    if parent: h.parent = parent
    sk = h.modifiers.new("sk", "SKIN"); h.modifiers.new("ss", "SUBSURF")
    for v in me.skin_vertices[0].data: v.radius = (0.007 * s, 0.007 * s)
    me.materials.append(m)
    return [o1, h]

def wall_clock(name, loc, rot=0.0, d=0.32):
    g = import_ph("wall_clock", (0, 0, 0), rot=0, height=d)
    g.rotation_euler[0] = math.radians(0)
    e = G(name, loc, rot); g.parent = e
    return e

def trash_can(name, loc, h=0.72, color=(0.32, 0.33, 0.34)):
    g = G(name, loc)
    m = flat("TrashGrey%s" % (color,), color, rough=0.55)
    cyl(name + "_body", 0.21, h, (0, 0, 0), m, r2=0.25, parent=g, verts=40)
    cyl(name + "_rim", 0.255, 0.04, (0, 0, h - 0.02), m, parent=g, verts=40)
    cyl(name + "_bag", 0.245, 0.06, (0, 0, h - 0.03), flat("TrashBag", (0.02, 0.02, 0.02), rough=0.3), parent=g, verts=40)
    for k in range(4):
        a = k * math.pi / 2
        box(name + "_rib", (0.03, 0.02, h * 0.8), (0.235 * math.cos(a) * 0.95, 0.235 * math.sin(a) * 0.95, 0.06), m, rot=(0, 0, math.degrees(a)), parent=g)
    return g

def hall(W, D, H, right_turn=None, left_turn=None, tint=(0.8, 0.76, 0.64)):
    """School corridor with navy/gold stripe; *_turn = (y0, y1) openings leading to side corridors."""
    floor = tex_mat("VCTHall", "vct_hall.png", scale=1.22, rough=0.2, rough_png="vct_hall_rough.png", rough_mul=0.45, coat=0.6)
    wall = pbr("concrete_block_wall", 1.6, tint=tint, tint_mix=0.55, bump=0.6, name="HallBlock")
    ceil = tex_mat("Ceil", "ceiling_tile.png", scale=1.2, rough=0.9, bump_png="ceiling_tile_bump.png", bump=0.15)
    room_shell(W, D, H, floor, wall, ceil, right_holes=[(right_turn[0], right_turn[1], 0, 2.6)] if right_turn else (),
               left_holes=[(left_turn[0], left_turn[1], 0, 2.6)] if left_turn else ())
    for t, sx in ((right_turn, 1), (left_turn, -1)):
        if not t: continue
        y0, y1 = t[0] - 0.2, t[1] + 0.2; yc = (y0 + y1) / 2
        x0, x1 = (W / 2, W / 2 + 6.5) if sx > 0 else (-W / 2 - 6.5, -W / 2)
        floor_plane("TurnFloor", x0, x1, y0, y1, 0, floor); floor_plane("TurnCeil", x0, x1, y0, y1, H, ceil, flip=True)
        box("TurnWallA", (6.5, 0.2, H), ((x0 + x1) / 2, y0, 0), wall); box("TurnWallB", (6.5, 0.2, H), ((x0 + x1) / 2, y1, 0), wall)
        box("TurnEnd", (0.2, y1 - y0, H), (x1 + 0.1 if sx > 0 else x0 - 0.1, yc, 0), wall)
        area("TurnLight", ((x0 + x1) / 2, yc, H - 0.05), (1.2, 1.2), 90, (1, 0.97, 0.92))
        lockers("LockTurn", 8, ((x0 + x1) / 2, y1, 0), 180, color=(0.12, 0.2, 0.36), number0=1201)
    navy = flat("Navy", (0.008, 0.02, 0.06), rough=0.4)
    gold = flat("GoldPaint", (0.75, 0.52, 0.12), rough=0.4)
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.004)
        holes = right_turn if sx > 0 else left_turn
        segs = [(-3, D)] if not holes else [(-3, holes[0]), (holes[1], D)]
        for a, b in segs:
            box("Stripe", (0.012, b - a, 0.16), (x, (a + b) / 2, 1.22), navy)
            box("StripeG", (0.013, b - a, 0.03), (x, (a + b) / 2, 1.4), gold)
    box("StripeB", (W, 0.012, 0.16), (0, D - 0.006, 1.22), navy)
    box("StripeBG", (W, 0.013, 0.03), (0, D - 0.007, 1.4), gold)
    baseboards(W, D)
    fluorescent_grid(W, D, H, nx=2, ny=4, energy=55, y0=0.0)
    return navy

def hanging_sign(name, img, loc, w=1.1, h=0.32, rot=0.0):
    navy = flat("Navy", (0.008, 0.02, 0.06), rough=0.4)
    g = G(name, loc, rot)
    s = plane(name + "_img", w, h, (0, -0.012, 0.0), image_mat(os.path.join(TEX, img), alpha=False), parent=g)
    box(name + "_box", (w + 0.04, 0.02, h + 0.04), (0, 0, -h / 2 - 0.02), navy, parent=g)
    for sx in (-0.35, 0.35): cyl(name + "_chain", 0.004, 0.32, (sx * w, 0, h / 2), M()["steel"], parent=g)
    return g

def vending(name, loc, rot=0.0):
    g = G(name, loc, rot)
    red = flat("VendRed", (0.55, 0.04, 0.03), rough=0.35, metal=0.3, coat=0.5)
    box(name + "_body", (0.95, 0.85, 1.85), (0, 0.425, 0), red, bevel=0.01, parent=g)
    box(name + "_win", (0.62, 0.02, 1.25), (-0.1, -0.005, 0.45), flat("VendInside", (0.08, 0.08, 0.09), rough=0.5), parent=g)
    random.seed(4)
    cols = [(0.9, 0.7, 0.1), (0.1, 0.4, 0.8), (0.8, 0.1, 0.1), (0.1, 0.6, 0.2), (0.9, 0.4, 0.05), (0.5, 0.1, 0.5), (0.95, 0.9, 0.85)]
    for r in range(5):
        z = 0.5 + r * 0.24
        box(name + f"_sh{r}", (0.6, 0.12, 0.01), (-0.1, -0.06, z), M()["steel"], parent=g)
        for c in range(5):
            col = random.choice(cols)
            box(name + f"_sn{r}{c}", (0.09, 0.03, 0.15), (-0.34 + c * 0.12, -0.05, z + 0.012), flat("Snack%s" % (col,), col, rough=0.3, coat=0.6), parent=g)
    gl = box(name + "_glass", (0.64, 0.01, 1.27), (-0.1, -0.03, 0.44), flat("VendGlass", (0.95, 0.97, 0.98), rough=0.0, transmission=1.0, ior=1.3), parent=g)
    gl.visible_shadow = False
    pl = point(name + "_lt", (0, 0, 0), 8, (0.85, 0.95, 1.0)); pl.parent = g; pl.location = (-0.1, -0.1, 1.6)
    box(name + "_pad", (0.18, 0.02, 0.4), (0.33, -0.005, 0.95), flat("VendPad", (0.12, 0.12, 0.12), rough=0.4), parent=g)
    box(name + "_slot", (0.5, 0.03, 0.14), (-0.1, -0.01, 0.2), flat("VendSlot", (0.03, 0.03, 0.03), rough=0.4), parent=g)
    plane(name + "_sign", 0.62, 0.13, (-0.1, -0.003, 1.78), image_mat(os.path.join(TEX, "vend_front.png"), emit=2.0, alpha=False), parent=g)
    return g

def cafe_table(name, loc, rot=0.0, L=2.4):
    g = G(name, loc, rot)
    top = flat("CafeTop", (0.78, 0.74, 0.64), rough=0.3, coat=0.3)
    seat = flat("CafeSeat", (0.12, 0.22, 0.45), rough=0.35)
    frame = flat("CafeFrame", (0.2, 0.2, 0.22), rough=0.4, metal=0.7)
    box(name + "_top", (L, 0.76, 0.03), (0, 0, 0.72), top, bevel=0.005, parent=g)
    for sy in (-1, 1):
        box(name + "_bench", (L * 0.92, 0.3, 0.03), (0, sy * 0.68, 0.44), seat, bevel=0.005, parent=g)
        box(name + "_rail", (L * 0.9, 0.04, 0.04), (0, sy * 0.5, 0.2), frame, parent=g)
        for sx in (-1, 1):
            box(name + "_leg", (0.04, 0.04, 0.44), (sx * L * 0.4, sy * 0.68, 0), frame, parent=g)
    for sx in (-1, 1):
        box(name + "_tleg", (0.05, 0.05, 0.72), (sx * L * 0.42, 0, 0), frame, parent=g)
        box(name + "_cross", (0.04, 1.4, 0.04), (sx * L * 0.4, 0, 0.2), frame, parent=g)
    return g

def lunch_tray(name, loc, rot=0.0):
    g = G(name, loc, rot)
    tray = flat("TrayTan", (0.62, 0.5, 0.36), rough=0.35)
    box(name + "_t", (0.42, 0.3, 0.015), (0, 0, 0), tray, bevel=0.006, parent=g)
    tot = flat("Tots", (0.75, 0.48, 0.18), rough=0.6)
    random.seed(2)
    for i in range(9):
        o = cyl(name + f"_tot{i}", 0.012, 0.032, (-0.12 + (i % 3) * 0.028 + random.uniform(-.004, .004), -0.06 + (i // 3) * 0.03, 0.016), tot, rot=(90, 0, random.uniform(0, 60)), verts=10, parent=g)
    sphere(name + "_roll", 0.04, (0.1, -0.06, 0.04), flat("Roll", (0.75, 0.5, 0.25), rough=0.5), scale=(1.2, 1, 0.75), parent=g)
    corn = flat("Corn", (0.95, 0.75, 0.15), rough=0.4)
    for i in range(30):
        sphere(name + f"_c{i}", 0.006, (0.04 + random.uniform(-0.05, 0.05), 0.07 + random.uniform(-0.04, 0.04), 0.02), corn, segs=8, parent=g)
    box(name + "_spork", (0.14, 0.015, 0.005), (-0.05, 0.1, 0.016), flat("Spork", (0.95, 0.95, 0.93), rough=0.3), rot=(0, 0, 10), parent=g)
    return g

def milk_carton(name, loc, rot=0.0, s=1.0):
    g = G(name, loc, rot)
    w, h = 0.065 * s, 0.1 * s
    lab = image_mat(os.path.join(TEX, "milk_label.png"), alpha=False, rough=0.5)
    box(name + "_b", (w, w, h), (0, 0, 0), flat("MilkWhite", (0.9, 0.88, 0.85), rough=0.5), parent=g)
    plane(name + "_l", w * 0.98, h * 0.95, (0, -w / 2 - 0.001, h / 2), lab, parent=g)
    me = bpy.data.meshes.new(name + "_gable")
    me.from_pydata([(-w/2, -w/2, 0), (w/2, -w/2, 0), (w/2, w/2, 0), (-w/2, w/2, 0), (-w/2, 0, 0.035*s), (w/2, 0, 0.035*s)], [],
                   [(0, 1, 5, 4), (3, 4, 5, 2), (0, 4, 3), (1, 2, 5)])
    ob = bpy.data.objects.new(name + "_gable", me); bpy.context.collection.objects.link(ob); ob.parent = g; ob.location = (0, 0, h)
    me.materials.append(flat("MilkBrown", (0.4, 0.2, 0.08), rough=0.5))
    return g

def ladle(name, loc, rot=(0, 0, 0), s=1.0, parent=None):
    g = G(name, loc); g.rotation_euler = [math.radians(a) for a in rot]
    if parent: g.parent = parent
    st = flat("LadleSteel", (0.85, 0.85, 0.85), rough=0.12, metal=1.0)
    me = bpy.data.meshes.new(name + "_bowl"); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=0.05 * s)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.001], context="VERTS")
    bm.to_mesh(me); bm.free()
    b = bpy.data.objects.new(name + "_bowl", me); bpy.context.collection.objects.link(b); b.parent = g
    b.modifiers.new("sol", "SOLIDIFY").thickness = 0.002 * s
    me.materials.append(st)
    for p in me.polygons: p.use_smooth = True
    h = cyl(name + "_handle", 0.006 * s, 0.32 * s, (0.05 * s, 0, 0), st, rot=(0, 70, 0), parent=g, verts=12)
    sphere(name + "_hook", 0.009 * s, (0.05 * s + 0.3 * s * math.sin(math.radians(70)), 0, 0.3 * s * math.cos(math.radians(70))), st, parent=g, segs=12)
    return g

def mop_bucket(name, loc, rot=0.0):
    g = G(name, loc, rot)
    y = flat("MopYellow", (0.85, 0.6, 0.02), rough=0.35)
    cyl(name + "_b", 0.2, 0.32, (0, 0, 0.06), y, r2=0.24, verts=40, parent=g)
    cyl(name + "_w", 0.215, 0.02, (0, 0, 0.36), flat("MopWater", (0.22, 0.24, 0.12), rough=0.05), verts=40, parent=g)
    box(name + "_wr", (0.22, 0.22, 0.24), (0.0, 0.12, 0.36), flat("Wringer", (0.2, 0.2, 0.22), rough=0.4, metal=0.5), parent=g)
    for sx in (-1, 1):
        for sy in (-1, 1): sphere(name + "_whl", 0.035, (sx * 0.17, sy * 0.17, 0.035), M()["black"], parent=g, segs=12)
    h = cyl(name + "_mop", 0.012, 1.3, (0.05, 0.05, 0.15), flat("MopHandle", (0.55, 0.4, 0.25), rough=0.6), rot=(-10, 12, 0), parent=g)
    return g

def valve_wheel(name, loc, r=0.12, rot=(0, 0, 0), parent=None, color=(0.6, 0.04, 0.03)):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=24, radius=r); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    if parent: ob.parent = parent
    sk = ob.modifiers.new("sk", "SKIN"); ob.modifiers.new("ss", "SUBSURF")
    for v in me.skin_vertices[0].data: v.radius = (0.012, 0.012)
    m = flat("Valve%s" % (color,), color, rough=0.4, metal=0.3); me.materials.append(m)
    for k in range(3):
        box(name + "_sp", (r * 2, 0.012, 0.012), (0, 0, -0.006), m, rot=(0, 0, k * 60), parent=ob)
    return ob

def gauge(name, loc, r=0.08, rot=0.0, parent=None):
    g = G(name, loc, rot)
    if parent: g.parent = parent
    cyl(name + "_body", r, 0.04, (0, 0.02, 0), M()["brass"], rot=(90, 0, 0), parent=g)
    cyl(name + "_face", r * 0.85, 0.002, (0, -0.021, 0), image_mat(os.path.join(TEX, "gauge.png"), alpha=False, rough=0.2), rot=(90, 0, 0), parent=g)
    return g

def pipe(name, a, b, r=0.05, mat=None):
    a, b = Vector(a), Vector(b); d = b - a
    ob = cyl(name, r, d.length, a, mat or flat("PipeGrey", (0.35, 0.35, 0.36), rough=0.45, metal=0.7), verts=20)
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return ob

def desk_phone(name, loc, rot=0.0, parent=None):
    g = G(name, loc, rot)
    if parent: g.parent = parent
    k = flat("PhoneBlack", (0.03, 0.03, 0.035), rough=0.3)
    box(name + "_base", (0.2, 0.22, 0.06), (0, 0, 0), k, bevel=0.01, parent=g)
    box(name + "_hand", (0.22, 0.05, 0.04), (0, 0.07, 0.065), k, bevel=0.015, parent=g)
    box(name + "_pad", (0.09, 0.09, 0.005), (0.03, -0.04, 0.06), flat("PhonePad", (0.5, 0.5, 0.52), rough=0.3), parent=g)
    box(name + "_lcd", (0.07, 0.03, 0.004), (-0.06, -0.05, 0.06), flat("PhoneLCD", (0.4, 0.6, 0.4), emit=(0.3, 0.6, 0.3), emit_strength=1.5), parent=g)
    return g

def monitor(name, loc, rot=0.0, img=None, parent=None, w=0.5, h=0.31):
    g = G(name, loc, rot)
    if parent: g.parent = parent
    k = flat("MonBlack", (0.02, 0.02, 0.02), rough=0.35)
    box(name + "_foot", (0.2, 0.16, 0.015), (0, 0, 0), k, parent=g)
    box(name + "_neck", (0.04, 0.03, 0.12), (0, 0.03, 0.01), k, parent=g)
    box(name + "_bez", (w, 0.025, h), (0, 0.0, 0.11), k, bevel=0.004, parent=g)
    if img: plane(name + "_scr", w - 0.02, h - 0.02, (0, -0.0135, 0.11 + h / 2), image_mat(os.path.join(TEX, img), emit=0.6, alpha=False), parent=g)
    return g

def filing_cabinet(name, loc, rot=0.0, n=4, color=(0.55, 0.56, 0.55)):
    g = G(name, loc, rot); m = flat("FileCab%s" % (color,), color, rough=0.35, metal=0.6)
    box(name + "_b", (0.46, 0.65, 0.33 * n), (0, 0.32, 0), m, parent=g)
    for k in range(n):
        box(name + f"_d{k}", (0.42, 0.01, 0.3), (0, -0.005, 0.015 + 0.33 * k), m, bevel=0.003, parent=g)
        box(name + f"_h{k}", (0.12, 0.02, 0.02), (0, -0.02, 0.22 + 0.33 * k), M()["chrome"], parent=g)
    return g

def padlock(name, loc, s=1.0, parent=None):
    g = G(name, loc)
    if parent: g.parent = parent
    box(name + "_b", (0.05 * s, 0.02 * s, 0.045 * s), (0, 0, 0), M()["brass"], bevel=0.005, parent=g)
    me = bpy.data.meshes.new(name + "_sh"); bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=16, radius=0.017 * s); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name + "_sh", me); bpy.context.collection.objects.link(ob); ob.parent = g
    ob.location = (0, 0, 0.05 * s); ob.rotation_euler[0] = math.radians(90)
    ob.modifiers.new("sk", "SKIN"); ob.modifiers.new("ss", "SUBSURF")
    for v in me.skin_vertices[0].data: v.radius = (0.004 * s, 0.004 * s)
    me.materials.append(M()["chrome"])
    return g

def paperclip_bone(name, loc, s=1.0, parent=None):
    """A paperclip bent into a little bone (curve with a bevel)."""
    import math as m
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 0.0012 * s; cu.bevel_resolution = 3
    sp = cu.splines.new("POLY"); pts = []
    L, r = 0.035 * s, 0.006 * s
    for side in (1, -1):
        cx = side * L / 2
        for k in range(13):
            a = m.radians(-120 + k * 20) if side > 0 else m.radians(60 + k * 20)
            for j in (0,):
                pts.append((cx + r * m.cos(a), r * 0.9 + r * m.sin(a) * 1.0, 0))
        for k in range(13):
            a = m.radians(-120 + k * 20 - 0) if side > 0 else m.radians(60 + k * 20)
            pts.append((cx + r * m.cos(a), -r * 0.9 - r * m.sin(a) * 1.0, 0))
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts): p.co = (*c, 1)
    sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob); ob.location = loc
    if parent: ob.parent = parent
    cu.materials.append(flat("ClipSilver", (0.85, 0.85, 0.87), rough=0.15, metal=1.0))
    return ob

def fish(name, loc, s=1.0, rot=0.0, parent=None):
    g = G(name, loc, rot)
    if parent: g.parent = parent
    m = flat("FishRed", (0.9, 0.18, 0.04), rough=0.25, coat=0.6)
    sphere(name + "_body", 0.04 * s, (0, 0, 0), m, scale=(1.0, 0.35, 0.6), parent=g)
    me = bpy.data.meshes.new(name + "_tail")
    me.from_pydata([(0.035 * s, 0, 0), (0.07 * s, 0, 0.025 * s), (0.07 * s, 0, -0.025 * s)], [], [(0, 1, 2)])
    t = bpy.data.objects.new(name + "_tail", me); bpy.context.collection.objects.link(t); t.parent = g
    me.materials.append(m)
    sphere(name + "_eye", 0.005 * s, (-0.03 * s, -0.012 * s, 0.008 * s), flat("FishEye", (0.01, 0.01, 0.01), rough=0.1), parent=g)
    return g

def fish_tank(name, loc, rot=0.0, w=0.6, d=0.3, h=0.4):
    g = G(name, loc, rot)
    gl = flat("TankGlass", (0.97, 0.99, 0.99), rough=0.0, transmission=1.0, ior=1.5)
    wat = flat("TankWater", (0.8, 0.93, 0.95), rough=0.0, transmission=1.0, ior=1.33)
    k = flat("TankTrim", (0.02, 0.02, 0.02), rough=0.4)
    box(name + "_stand", (w + 0.04, d + 0.04, 0.03), (0, 0, 0), k, parent=g)
    shell = box(name + "_glass", (w, d, h), (0, 0, 0.03), gl, parent=g)
    shell.modifiers.new("sol", "SOLIDIFY").thickness = 0.006
    box(name + "_water", (w - 0.02, d - 0.02, h * 0.85), (0, 0, 0.04), wat, parent=g).visible_shadow = False
    shell.visible_shadow = False
    box(name + "_gravel", (w - 0.02, d - 0.02, 0.04), (0, 0, 0.035), flat("Gravel", (0.6, 0.45, 0.3), rough=0.9), parent=g)
    box(name + "_lid", (w + 0.01, d + 0.01, 0.03), (0, 0, 0.03 + h), k, parent=g)
    for i in range(4):
        cyl(name + f"_weed{i}", 0.006, 0.15 + i * 0.04, (-w / 2 + 0.08 + i * 0.05, 0.05, 0.07), flat("Weed", (0.1, 0.45, 0.15), rough=0.5), rot=(random.uniform(-10, 10), random.uniform(-10, 10), 0), parent=g)
    fish(name + "_fish", (0.05, -0.02, 0.24), s=1.6, rot=15, parent=g)
    pl = point(name + "_lt", (0, 0, 0), 2, (0.8, 0.95, 1.0)); pl.parent = g; pl.location = (0, 0, h)
    plane(name + "_lab", 0.12, 0.036, (0, -d / 2 - 0.004, 0.014), image_mat(os.path.join(TEX, "herring_label.png"), alpha=False), parent=g)
    return g

def gooseneck_mic(name, loc, rot=0.0, parent=None):
    g = G(name, loc, rot)
    if parent: g.parent = parent
    k = flat("PAConsole", (0.1, 0.1, 0.11), rough=0.35, metal=0.4)
    box(name + "_base", (0.32, 0.22, 0.06), (0, 0, 0), k, bevel=0.01, parent=g)
    plane(name + "_lab", 0.16, 0.04, (0, -0.111, 0.03), image_mat(os.path.join(TEX, "pa_label.png"), alpha=False), parent=g)
    for i in range(4): cyl(name + f"_knob{i}", 0.012, 0.02, (-0.11 + i * 0.05, -0.04, 0.06), M()["chrome"], parent=g)
    box(name + "_led", (0.015, 0.01, 0.01), (0.12, -0.08, 0.06), flat("LedRed", (1, 0.1, 0.05), emit=(1, 0.05, 0.02), emit_strength=8), parent=g)
    cu = bpy.data.curves.new(name + "_neck", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 0.006
    sp = cu.splines.new("BEZIER"); sp.bezier_points.add(1)
    sp.bezier_points[0].co = (0.08, 0.05, 0.06); sp.bezier_points[0].handle_right = (0.08, 0.05, 0.25); sp.bezier_points[0].handle_left = (0.08, 0.05, 0.0)
    sp.bezier_points[1].co = (0.0, -0.06, 0.32); sp.bezier_points[1].handle_left = (0.06, 0.0, 0.32); sp.bezier_points[1].handle_right = (-0.06, -0.12, 0.32)
    nk = bpy.data.objects.new(name + "_neck", cu); bpy.context.collection.objects.link(nk); nk.parent = g
    cu.materials.append(k)
    cyl(name + "_head", 0.022, 0.07, (0.0, -0.07, 0.3), flat("MicFoam", (0.05, 0.05, 0.05), rough=0.9), rot=(70, 0, 0), parent=g)
    return g

def fridge(name, loc, rot=0.0, notes=()):
    g = G(name, loc, rot)
    wh = flat("FridgeWhite", (0.86, 0.86, 0.84), rough=0.25, coat=0.4)
    box(name + "_b", (0.75, 0.72, 1.8), (0, 0.36, 0), wh, bevel=0.02, parent=g)
    box(name + "_gap", (0.74, 0.01, 0.01), (0, -0.002, 1.22), flat("Gap", (0.1, 0.1, 0.1), rough=0.5), parent=g)
    for z0, z1 in ((0.3, 1.0), (1.35, 1.7)): box(name + "_hd", (0.03, 0.04, z1 - z0), (0.32, -0.03, z0), M()["brushed"], parent=g)
    for i, (img, w, h, x, z, t) in enumerate(notes):
        p = plane(f"{name}_n{i}", w, h, (x, -0.004 - 0.0005 * i, z), image_mat(os.path.join(TEX, img), rough=0.7, alpha=False), parent=g); p.rotation_euler[1] = math.radians(t)
        sphere(f"{name}_mag{i}", 0.012, (x, -0.01, z + h / 2 - 0.02), flat(f"Mag{i}", [(0.8, 0.1, 0.1), (0.1, 0.3, 0.8), (0.1, 0.6, 0.2)][i % 3], rough=0.3), scale=(1, 0.5, 1), parent=g)
    return g

def coffee_maker(name, loc, rot=0.0):
    g = G(name, loc, rot)
    k = flat("CMBlack", (0.03, 0.03, 0.03), rough=0.35)
    box(name + "_base", (0.22, 0.26, 0.04), (0, 0, 0), k, parent=g)
    box(name + "_tower", (0.22, 0.1, 0.38), (0, 0.08, 0), k, parent=g)
    box(name + "_head", (0.22, 0.26, 0.08), (0, 0, 0.3), k, parent=g)
    cyl(name + "_carafe", 0.07, 0.17, (0, -0.03, 0.045), flat("CarafeGlass", (0.95, 0.97, 0.98), rough=0.02, transmission=1.0), parent=g, r2=0.055)
    cyl(name + "_coffee", 0.063, 0.05, (0, -0.03, 0.05), flat("OldCoffee", (0.08, 0.04, 0.015), rough=0.05), parent=g)
    box(name + "_handle", (0.02, 0.06, 0.1), (0.08, -0.03, 0.07), k, parent=g)
    box(name + "_led", (0.01, 0.005, 0.01), (0.07, -0.13, 0.02), flat("LedRed", (1, 0.1, 0.05), emit=(1, 0.05, 0.02), emit_strength=8), parent=g)
    return g

def donut_box(name, loc, rot=0.0):
    g = G(name, loc, rot)
    pink = flat("DonutBox", (0.95, 0.6, 0.7), rough=0.6)
    box(name + "_b", (0.36, 0.36, 0.07), (0, 0, 0), pink, parent=g)
    box(name + "_in", (0.34, 0.34, 0.06), (0, 0, 0.012), flat("BoxInside", (0.85, 0.8, 0.7), rough=0.8), parent=g)
    lid = box(name + "_lid", (0.36, 0.36, 0.005), (0, 0.18, 0.07), pink, parent=g)
    lid.location = (0, 0.18, 0.07); lid.rotation_euler[0] = math.radians(-100)
    me = bpy.data.meshes.new(name + "_donut"); bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=24, radius=0.045); bm.to_mesh(me); bm.free()
    dn = bpy.data.objects.new(name + "_donut", me); bpy.context.collection.objects.link(dn); dn.parent = g; dn.location = (0.06, -0.06, 0.035)
    dn.modifiers.new("sk", "SKIN"); dn.modifiers.new("ss", "SUBSURF").levels = 2
    for v in me.skin_vertices[0].data: v.radius = (0.022, 0.022)
    me.materials.append(flat("DonutGlaze", (0.55, 0.3, 0.12), rough=0.3, coat=0.5))
    return g

def copier(name, loc, rot=0.0):
    g = G(name, loc, rot)
    gr = flat("CopierGrey", (0.7, 0.7, 0.68), rough=0.4)
    dk = flat("CopierDark", (0.25, 0.26, 0.27), rough=0.4)
    box(name + "_b", (0.7, 0.65, 0.9), (0, 0, 0), gr, bevel=0.01, parent=g)
    for k in range(3): box(name + f"_tray{k}", (0.6, 0.01, 0.2), (0, -0.33, 0.08 + k * 0.25), gr, bevel=0.005, parent=g)
    for k in range(3): box(name + f"_th{k}", (0.2, 0.02, 0.02), (0, -0.34, 0.22 + k * 0.25), dk, parent=g)
    box(name + "_top", (0.7, 0.6, 0.15), (0, 0.02, 0.9), dk, parent=g)
    box(name + "_lid", (0.6, 0.45, 0.04), (0, 0.05, 1.05), gr, bevel=0.005, parent=g)
    box(name + "_panel", (0.3, 0.15, 0.04), (0.18, -0.32, 0.95), dk, rot=(20, 0, 0), parent=g)
    box(name + "_scr", (0.12, 0.005, 0.07), (0.15, -0.39, 0.99), flat("CopierLCD", (0.4, 0.8, 0.5), emit=(0.3, 0.7, 0.4), emit_strength=2), rot=(20, 0, 0), parent=g)
    box(name + "_out", (0.35, 0.3, 0.02), (-0.5, 0.0, 0.85), gr, parent=g)
    plane(name + "_jam", 0.18, 0.1, (-0.12, -0.326, 0.68), image_mat(os.path.join(TEX, "copier_jam.png"), alpha=False), parent=g)
    return g

def laptop(name, loc, rot=0.0, img=None, open_deg=105):
    g = G(name, loc, rot)
    al = flat("LaptopAlu", (0.6, 0.6, 0.62), rough=0.3, metal=0.9)
    box(name + "_base", (0.32, 0.22, 0.015), (0, 0, 0), al, bevel=0.004, parent=g)
    box(name + "_kb", (0.27, 0.1, 0.002), (0, 0.03, 0.015), flat("Keys", (0.05, 0.05, 0.05), rough=0.5), parent=g)
    lid = G(name + "_hinge", (0, 0.11, 0.015)); lid.parent = g
    lid.rotation_euler[0] = math.radians(open_deg - 90)
    box(name + "_lid", (0.32, 0.008, 0.21), (0, 0.004, 0), al, parent=lid)
    if img:
        plane(name + "_scr", 0.29, 0.18, (0, -0.001, 0.105), image_mat(os.path.join(TEX, img), emit=0.55, alpha=False), parent=lid)
    return g

def crt_computer(name, loc, rot=0.0, img=None):
    g = G(name, loc, rot)
    beige = flat("Beige", (0.72, 0.68, 0.58), rough=0.45)
    box(name + "_case", (0.42, 0.42, 0.12), (0, 0.02, 0), beige, bevel=0.01, parent=g)
    box(name + "_mon", (0.38, 0.38, 0.33), (0, 0.06, 0.12), beige, bevel=0.02, parent=g)
    box(name + "_back", (0.28, 0.2, 0.25), (0, 0.3, 0.15), beige, bevel=0.03, parent=g)
    if img: plane(name + "_scr", 0.29, 0.22, (0, -0.135, 0.285), image_mat(os.path.join(TEX, img), emit=0.7, alpha=False, rough=0.1), parent=g)
    box(name + "_kb", (0.42, 0.15, 0.025), (0, -0.33, 0), beige, bevel=0.005, parent=g)
    box(name + "_mouse", (0.05, 0.08, 0.025), (0.3, -0.3, 0), beige, bevel=0.01, parent=g)
    return g

def globe(name, loc, h=0.55):
    g = G(name, loc)
    wd = M()["darkwood"]
    cyl(name + "_base", 0.13, 0.03, (0, 0, 0), wd, parent=g)
    cyl(name + "_post", 0.015, h * 0.45, (0, 0, 0.03), M()["brass"], parent=g)
    r = h * 0.3
    s = sphere(name + "_ball", r, (0, 0, h * 0.48 + r * 0.6), None, parent=g, segs=48)
    m = bpy.data.materials.new(name + "_m"); nt, b, out = _nodes(m)
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.join(TEX, "globe.png"))
    tc = nt.nodes.new("ShaderNodeTexCoord"); nt.links.new(tc.outputs["Generated"], t.inputs["Vector"])
    t.projection = "SPHERE"; nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.25
    s.data.materials.append(m); s.rotation_euler = (math.radians(23), 0, math.radians(40))
    me = bpy.data.meshes.new(name + "_ring"); bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=40, radius=r * 1.12); bm.to_mesh(me); bm.free()
    ring = bpy.data.objects.new(name + "_ring", me); bpy.context.collection.objects.link(ring); ring.parent = g
    ring.location = s.location; ring.rotation_euler = (math.radians(90), math.radians(23), 0)
    ring.modifiers.new("sk", "SKIN"); ring.modifiers.new("ss", "SUBSURF")
    for v in me.skin_vertices[0].data: v.radius = (0.006, 0.006)
    me.materials.append(M()["brass"])
    return g

def card_catalog(name, loc, rot=0.0, cols=4, rows=6):
    g = G(name, loc, rot)
    wd = pbr("wood_table", 1.0, rough_mul=0.7, hue_shift=(0.5, 1.1, 0.8), name="CatWood")
    w, h = cols * 0.16 + 0.06, rows * 0.13 + 0.06
    box(name + "_b", (w, 0.45, h), (0, 0.225, 0.55), wd, bevel=0.01, parent=g)
    for sx in (-1, 1): box(name + "_leg", (0.05, 0.05, 0.55), (sx * (w / 2 - 0.05), 0.2, 0), wd, parent=g)
    for i in range(cols):
        for j in range(rows):
            x = -w / 2 + 0.03 + 0.16 * (i + 0.5); z = 0.58 + 0.13 * j
            box(name + f"_d{i}{j}", (0.145, 0.012, 0.115), (x, -0.006, z), wd, bevel=0.003, parent=g)
            box(name + f"_p{i}{j}", (0.05, 0.015, 0.012), (x, -0.016, z + 0.03), M()["brass"], parent=g)
            box(name + f"_l{i}{j}", (0.04, 0.003, 0.02), (x, -0.013, z + 0.07), flat("CardLabel", (0.92, 0.9, 0.82), rough=0.6), parent=g)
    return g

def easel(name, loc, rot=0.0, img=None, cw=0.6, ch=0.75):
    g = G(name, loc, rot)
    wd = flat("EaselWood", (0.62, 0.45, 0.28), rough=0.6)
    for sx in (-1, 1): box(name + "_leg", (0.04, 0.03, 1.8), (sx * 0.3, 0, 0), wd, rot=(8, 0, -sx * 8), parent=g)
    box(name + "_back", (0.04, 0.03, 1.6), (0, 0.35, 0), wd, rot=(-14, 0, 0), parent=g)
    box(name + "_tray", (0.75, 0.08, 0.03), (0, -0.07, 0.8), wd, parent=g)
    if img:
        cv = G(name + "_cv", (0, -0.09, 0.83), 0); cv.parent = g; cv.rotation_euler[0] = math.radians(-8)
        box(name + "_canvas", (cw, 0.025, ch), (0, 0, 0), flat("CanvasEdge", (0.92, 0.9, 0.85), rough=0.8), parent=cv)
        plane(name + "_paint", cw - 0.004, ch - 0.004, (0, -0.0135, ch / 2), image_mat(os.path.join(TEX, img), alpha=False, rough=0.55), parent=cv)
    return g

def clay_bone(name, loc, rot=0.0, s=1.0):
    g = G(name, loc, rot)
    clay = flat("Clay", (0.62, 0.32, 0.18), rough=0.75)
    cyl(name + "_shaft", 0.022 * s, 0.2 * s, (-0.1 * s, 0, 0.024 * s), clay, rot=(0, 90, 0), parent=g)
    for sx in (-1, 1):
        for sy in (-1, 1): sphere(name + "_k", 0.03 * s, (sx * 0.105 * s, sy * 0.022 * s, 0.026 * s), clay, parent=g)
    return g

def palette(name, loc, rot=0.0):
    g = G(name, loc, rot)
    p = cyl(name + "_p", 0.15, 0.008, (0, 0, 0), flat("PaletteWood", (0.7, 0.55, 0.36), rough=0.5), parent=g, verts=40)
    p.scale = (1.3, 0.9, 1)
    random.seed(9)
    cols = [(0.35, 0.22, 0.12), (0.4, 0.25, 0.15), (0.3, 0.2, 0.1), (0.45, 0.3, 0.18), (0.8, 0.1, 0.1), (0.1, 0.3, 0.8), (0.9, 0.8, 0.1)]
    for i, c in enumerate(cols):
        a = i / len(cols) * 6.28
        sphere(name + f"_b{i}", 0.025, (0.13 * math.cos(a), 0.085 * math.sin(a), 0.01), flat(f"Paint{i}", c, rough=0.2, coat=0.4), scale=(1, 1, 0.35), parent=g)
    for i in range(4): cyl(name + f"_br{i}", 0.006, 0.25, (-0.05 + i * 0.03, -0.05, 0.02), flat("BrushHandle", (0.8, 0.3, 0.1), rough=0.4), rot=(0, 85, 20 + i * 10), parent=g)
    return g

def scissors(name, loc, rot=0.0, s=1.0):
    g = G(name, loc, rot)
    blue = flat("ScissorBlue", (0.1, 0.3, 0.8), rough=0.3)
    for sy in (-1, 1):
        me = bpy.data.meshes.new(name + "_ring"); bm = bmesh.new()
        bmesh.ops.create_circle(bm, segments=20, radius=0.022 * s); bm.to_mesh(me); bm.free()
        r = bpy.data.objects.new(name + "_ring", me); bpy.context.collection.objects.link(r); r.parent = g; r.location = (-0.05 * s, sy * 0.025 * s, 0.006)
        r.modifiers.new("sk", "SKIN"); r.modifiers.new("ss", "SUBSURF")
        for v in me.skin_vertices[0].data: v.radius = (0.006 * s, 0.006 * s)
        me.materials.append(blue)
        box(name + "_blade", (0.09 * s, 0.012 * s, 0.003), (0.03 * s, sy * 0.004 * s, 0.004), M()["chrome"], rot=(0, 0, -sy * 6), parent=g)
    return g

def upright_piano(name, loc, rot=0.0):
    g = G(name, loc, rot)
    pw = flat("PianoBlack", (0.015, 0.012, 0.01), rough=0.12, coat=1.0)
    box(name + "_body", (1.5, 0.6, 1.25), (0, 0.15, 0), pw, bevel=0.01, parent=g)
    box(name + "_shelf", (1.5, 0.3, 0.06), (0, -0.25, 0.7), pw, parent=g)
    for sx in (-1, 1): box(name + "_cheek", (0.06, 0.3, 0.1), (sx * 0.72, -0.25, 0.72), pw, parent=g)
    wk = flat("Ivory", (0.92, 0.9, 0.84), rough=0.3); bk = flat("Ebony", (0.02, 0.02, 0.02), rough=0.3)
    n = 36
    for i in range(n):
        box(name + f"_w{i}", (1.36 / n - 0.002, 0.14, 0.02), (-0.68 + 1.36 / n * (i + 0.5), -0.3, 0.76), wk, parent=g)
        if i % 7 not in (2, 6) and i < n - 1:
            box(name + f"_b{i}", (0.012, 0.085, 0.02), (-0.68 + 1.36 / n * (i + 1), -0.27, 0.78), bk, parent=g)
    box(name + "_lid", (1.4, 0.03, 0.4), (0, -0.14, 0.85), pw, rot=(-10, 0, 0), parent=g)
    for i, x in enumerate((-0.2, 0.0, 0.2)): box(name + f"_ped{i}", (0.05, 0.12, 0.02), (x, -0.25, 0.04), M()["brass"], parent=g)
    bench = G(name + "_bench", (0, -0.75, 0)); bench.parent = g
    box(name + "_bt", (0.9, 0.36, 0.06), (0, 0, 0.46), pw, parent=bench)
    for sx in (-1, 1):
        for sy in (-1, 1): box(name + "_bl", (0.04, 0.04, 0.46), (sx * 0.4, sy * 0.14, 0), pw, parent=bench)
    return g

def trumpet(name, loc, rot=(0, 0, 0), s=1.0, parent=None):
    g = G(name, loc); g.rotation_euler = [math.radians(a) for a in rot]
    if parent: g.parent = parent
    br = flat("TrumpetBrass", (0.95, 0.7, 0.3), rough=0.12, metal=1.0)
    cyl(name + "_lead", 0.007 * s, 0.25 * s, (-0.2 * s, 0, 0), br, rot=(0, 90, 0), parent=g, verts=16)
    cyl(name + "_bell", 0.012 * s, 0.22 * s, (0.05 * s, 0, 0), br, rot=(0, 90, 0), r2=0.062 * s, parent=g, verts=32)
    cyl(name + "_tube2", 0.007 * s, 0.3 * s, (-0.2 * s, 0, -0.05 * s), br, rot=(0, 90, 0), parent=g, verts=16)
    for i in range(3): cyl(name + f"_v{i}", 0.009 * s, 0.09 * s, (-0.07 * s + i * 0.025 * s, 0, -0.07 * s), br, parent=g, verts=16)
    cyl(name + "_mp", 0.009 * s, 0.03 * s, (-0.23 * s, 0, 0), br, rot=(0, 90, 0), r2=0.004 * s, parent=g)
    return g

def drum_kit(name, loc, rot=0.0):
    g = G(name, loc, rot)
    shell = flat("DrumRed", (0.5, 0.04, 0.05), rough=0.15, coat=0.8)
    head = flat("DrumHead", (0.9, 0.88, 0.82), rough=0.6)
    chrome = M()["chrome"]
    bd = cyl(name + "_bass", 0.28, 0.4, (0, 0.2, 0.28), shell, rot=(90, 0, 0), parent=g, verts=40)
    cyl(name + "_bassH", 0.27, 0.005, (0, -0.205, 0.28), head, rot=(90, 0, 0), parent=g, verts=40)
    for (x, y, z, r, h) in ((-0.42, -0.25, 0.62, 0.18, 0.14), (-0.12, 0.05, 0.75, 0.13, 0.11), (0.18, 0.05, 0.75, 0.14, 0.12), (0.48, -0.2, 0.45, 0.2, 0.3)):
        cyl(name + "_tom", r, h, (x, y, z), shell, parent=g, verts=36)
        cyl(name + "_tomH", r * 0.97, 0.004, (x, y, z + h), head, parent=g, verts=36)
        cyl(name + "_stand", 0.01, z, (x, y + 0.02, 0), chrome, parent=g)
    for (x, y, z, r) in ((-0.65, 0.1, 1.15, 0.22), (0.7, 0.2, 1.25, 0.26)):
        cyl(name + "_cym", r, 0.006, (x, y, z), flat("Cymbal", (0.85, 0.6, 0.25), rough=0.2, metal=1.0), r2=r * 0.15, parent=g, verts=40)
        cyl(name + "_cstand", 0.009, z, (x, y, 0), chrome, parent=g)
    for i in range(2):
        cyl(name + f"_stick{i}", 0.007, 0.4, (-0.62, -0.38 + i * 0.05, 0.78), flat("StickWood", (0.8, 0.65, 0.42), rough=0.5), rot=(0, 88, 15 + i * 8), parent=g)
    return g

def music_stand(name, loc, rot=0.0, img=None):
    g = G(name, loc, rot); k = flat("StandBlack", (0.03, 0.03, 0.03), rough=0.4, metal=0.5)
    cyl(name + "_post", 0.012, 1.1, (0, 0, 0), k, parent=g)
    for a in range(3): box(name + "_foot", (0.3, 0.02, 0.02), (0, 0, 0.01), k, rot=(0, 0, a * 120), parent=g)
    desk = box(name + "_desk", (0.5, 0.01, 0.35), (0, 0, 1.0), k, rot=(-20, 0, 0), parent=g)
    if img:
        p = plane(name + "_sheet", 0.3, 0.39, (0, -0.06, 1.2), image_mat(os.path.join(TEX, img), alpha=False, rough=0.7), parent=g); p.rotation_euler[0] = math.radians(-20)
    return g

def metronome(name, loc, rot=0.0, s=1.0):
    g = G(name, loc, rot)
    wd = M()["darkwood"]
    cyl(name + "_body", 0.07 * s, 0.22 * s, (0, 0, 0), wd, verts=4, r2=0.025 * s, parent=g).rotation_euler[2] = math.radians(45)
    box(name + "_face", (0.06 * s, 0.003, 0.16 * s), (0, -0.045 * s, 0.03 * s), flat("MetFace", (0.85, 0.8, 0.65), rough=0.5), rot=(-11, 0, 0), parent=g)
    box(name + "_arm", (0.006 * s, 0.006 * s, 0.17 * s), (0, -0.05 * s, 0.04 * s), M()["brass"], rot=(-11, 14, 0), parent=g)
    return g

def beaker(name, loc, r=0.05, h=0.14, liquid=(0.2, 0.9, 0.3), fill=0.6, glow=1.5, bubbles=12, parent=None):
    g = G(name, loc)
    if parent: g.parent = parent
    gl = flat("LabGlass", (0.97, 0.99, 0.99), rough=0.0, transmission=1.0, ior=1.45)
    sh = cyl(name + "_glass", r, h, (0, 0, 0), gl, parent=g, verts=40)
    sh.modifiers.new("sol", "SOLIDIFY").thickness = 0.002
    me = sh.data
    lq = cyl(name + "_liq", r * 0.95, h * fill, (0, 0, 0.002), flat("Liquid%s" % (liquid,), liquid, rough=0.05, transmission=0.8, emit=liquid, emit_strength=glow), parent=g, verts=40)
    lq.visible_shadow = False; sh.visible_shadow = False
    random.seed(len(name))
    for i in range(bubbles):
        sphere(name + f"_bub{i}", random.uniform(0.003, 0.008), (random.uniform(-r * 0.6, r * 0.6), random.uniform(-r * 0.6, r * 0.6), random.uniform(0.01, h * fill)), flat("Bubble", (1, 1, 1), rough=0.0, transmission=1.0, ior=1.1), parent=g, segs=10)
    return g

def lab_bench(name, loc, rot=0.0, L=2.4, d=0.8):
    g = G(name, loc, rot)
    top = flat("Epoxy", (0.03, 0.03, 0.035), rough=0.25, coat=0.5)
    cab = flat("LabCab", (0.55, 0.42, 0.28), rough=0.45)
    box(name + "_cab", (L, d - 0.06, 0.86), (0, 0, 0), cab, bevel=0.005, parent=g)
    box(name + "_top", (L + 0.04, d, 0.035), (0, 0, 0.86), top, bevel=0.004, parent=g)
    for i in range(int(L / 0.6)):
        box(name + f"_dl{i}", (0.008, 0.01, 0.7), (-L / 2 + 0.6 * (i + 1), -d / 2 + 0.025, 0.08), flat("Gap", (0.1, 0.1, 0.1), rough=0.5), parent=g)
    return g
