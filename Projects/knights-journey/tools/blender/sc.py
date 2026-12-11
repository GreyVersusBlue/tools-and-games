"""Small shared helpers for the batch 3+ scene scripts: lights, haze boxes
inset from the walls, removing set pieces, and a handful of props that
only a few scenes need (nasal helm, mail hauberk, chair, iron key, hoof
prints, hung cloak, open ledger, plain map sheet)."""
import math

import bmesh
import bpy
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_props as KP


def area(name, loc, aim, energy, colour=(1.0, 0.95, 0.88), size=(1.0, 1.0), seen=False):
    """A rectangular area light at loc pointing at aim. Not seen by the
    camera or in reflections unless seen=True."""
    L = bpy.data.lights.new(name, "AREA")
    L.energy, L.color, L.shape = energy, colour, "RECTANGLE"
    L.size, L.size_y = size
    ob = bpy.data.objects.new(name, L)
    C.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if not seen:
        ob.visible_camera = False
        ob.visible_glossy = False
    return ob


def spot(name, loc, aim, energy, colour=(1.0, 0.9, 0.75), angle=20.0, blend=0.4, soft=0.05):
    L = bpy.data.lights.new(name, "SPOT")
    L.energy, L.color, L.spot_size, L.spot_blend, L.shadow_soft_size = energy, colour, math.radians(angle), blend, soft
    ob = bpy.data.objects.new(name, L)
    C.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob


def room_haze(density, colour, aniso, x0, x1, y0, y1, h, inset=0.03):
    """C.haze in a box kept off every wall (a box face flush with a wall
    face turns the wall black)."""
    return C.haze(density, colour, aniso, box=((x0 + inset, y0 + inset, inset), (x1 - inset, y1 - inset, h - inset)))


def drop(name):
    ob = bpy.data.objects.get(name)
    if ob is None:
        return
    for ch in list(ob.children_recursive):
        bpy.data.objects.remove(ch, do_unlink=True)
    bpy.data.objects.remove(ob, do_unlink=True)


# --------------------------------------------------------------------------
# materials
# --------------------------------------------------------------------------
def mail_mat(name="Mail", col=(0.80, 0.80, 0.78), scale=90.0):
    """Riveted mail seen at arm's length: a dull steel with a field of small
    rings in the bump and roughness, so the links catch a soft sheen."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bs.inputs["Base Color"].default_value = (*col, 1)
    bs.inputs["Metallic"].default_value = 1.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale * 1.35, scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    vo = nt.nodes.new("ShaderNodeTexVoronoi")
    vo.feature = "F1"
    vo.inputs["Randomness"].default_value = 0.7
    nt.links.new(mp.outputs["Vector"], vo.inputs["Vector"])
    # ring: distance near 0.38 is metal, centre and gaps are dark holes
    rr = nt.nodes.new("ShaderNodeMapRange")
    rr.inputs["From Min"].default_value, rr.inputs["From Max"].default_value = 0.10, 0.50
    nt.links.new(vo.outputs["Distance"], rr.inputs["Value"])
    ring = nt.nodes.new("ShaderNodeMath")
    ring.operation = "PINGPONG"
    ring.inputs[1].default_value = 0.5
    nt.links.new(rr.outputs["Result"], ring.inputs[0])
    ring2 = nt.nodes.new("ShaderNodeMath")
    ring2.operation = "MULTIPLY"
    ring2.use_clamp = True
    ring2.inputs[1].default_value = 2.0
    nt.links.new(ring.outputs[0], ring2.inputs[0])
    ring = ring2
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1.0
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(ring.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    ro = nt.nodes.new("ShaderNodeMapRange")
    ro.inputs["To Min"].default_value, ro.inputs["To Max"].default_value = 0.42, 0.14
    nt.links.new(ring.outputs[0], ro.inputs["Value"])
    nt.links.new(ro.outputs["Result"], bs.inputs["Roughness"])
    cv = nt.nodes.new("ShaderNodeMix")
    cv.data_type = "RGBA"
    cv.inputs[6].default_value = (0.30, 0.30, 0.29, 1)
    cv.inputs[7].default_value = (*col, 1)
    nt.links.new(ring.outputs[0], cv.inputs[0])
    nt.links.new(cv.outputs[2], bs.inputs["Base Color"])
    return m


# --------------------------------------------------------------------------
# props
# --------------------------------------------------------------------------
def nasal_helm(name="NasalHelm", salt=0, steel=None):
    """A plain conical steel helm with a nasal bar, standing on its rim, the
    nasal toward -Y. Open: no visor, no plume, no device."""
    st = steel or C.M("steel", kind="dull")
    prof = [(0.0, 0.0), (0.105, 0.0), (0.108, 0.02), (0.106, 0.07), (0.095, 0.12), (0.07, 0.17), (0.035, 0.205),
            (0.0, 0.222)]
    shell = C.lathe(name + "_shell", prof, 48, st, True)
    sol = C.add_mod(shell, "SOLIDIFY", thickness=0.003)
    band = C.lathe(name + "_band", [(0.106, 0.0), (0.112, 0.0), (0.112, 0.025), (0.106, 0.025)], 48, st, True)
    nas = C.box_mesh(name + "_nasal", (0.022, 0.006, 0.075), (0, -0.111, -0.03), st)
    C.bevel(nas, 0.002)
    rivets = []
    for k in range(10):
        a = k / 10 * 2 * math.pi
        rv = C.lathe("%s_r%d" % (name, k), [(0, 0), (0.004, 0), (0.003, 0.003), (0, 0.004)], 8, C.M("iron"))
        rv.rotation_euler = (math.pi / 2, 0, a + math.pi / 2)
        rv.location = (0.112 * math.sin(a), -0.112 * math.cos(a), 0.0125)
        rivets.append(rv)
    g = KP.group(name, [shell, band, nas] + rivets)
    for o in [shell, band, nas] + rivets:
        o.location.z += 0.045
    return g


def draped(name, w, d, mat, rail, fall=0.6, salt=0, nx=28, ny=40, wave=0.02):
    """A cloth hung over a horizontal bar along X at height rail: both halves
    fall to fall below the bar, a little flared and wavy at the hem."""
    r = C.rng(salt)
    ph = r.uniform(0, 6)

    def fn(x, y):
        t = abs(y) / (d / 2)                     # 0 at the bar, 1 at the hems
        drop_ = fall * t
        flare = 0.03 + 0.12 * t * t
        yy = math.copysign(0.02 + flare, y)
        return (x * (1 + 0.08 * t), yy + wave * t * math.sin(x * 9 + ph + y * 3), rail - drop_)
    return KP.sheet(name, w, d, nx, ny, mat, fn, thick=0.003)


def hauberk_on_stand(name="Hauberk", salt=0):
    """A mail shirt draped on a T-shaped wooden stand: an upright, a
    shoulder bar, the mail hanging in a wide skirt with sleeves to the
    elbows. Front faces -Y. Stand foot on z = 0."""
    oak = C.M("oak", age="dark")
    parts = [C.box_mesh(name + "_foot", (0.5, 0.5, 0.06), (0, 0, 0.03), oak),
             C.box_mesh(name + "_post", (0.07, 0.07, 1.5), (0, 0, 0.78), oak),
             C.box_mesh(name + "_bar", (0.52, 0.06, 0.06), (0, 0, 1.48), oak),
             C.box_mesh(name + "_cap", (0.09, 0.09, 0.05), (0, 0, 1.535), oak)]
    mail = mail_mat()
    r = C.rng(salt)

    def body(x, y):
        # y runs round the body: build a tube-ish drape flattened front/back
        a = y / 0.5 * math.pi                    # -pi..pi
        t = (x + 0.5)                             # 0 at the hem, 1 at the shoulders
        waist = 0.17 + 0.05 * (1 - t) ** 2 + 0.06 * max(0.0, t - 0.7) / 0.3
        rad = waist + (0.045 * math.sin(a * 9 + t * 2.5) + 0.015 * math.sin(a * 23)) * (1 - t) ** 1.3
        z = 0.62 + t * 0.86 - 0.05 * abs(math.sin(a)) * max(0.0, t - 0.85) / 0.15
        return (rad * math.sin(a) * 1.35, rad * math.cos(a) * 0.70, z)
    sh = KP.sheet(name + "_body", 1.0, 1.0, 40, 64, mail, body, thick=0.004)
    parts.append(sh)
    for s in (-1, 1):
        def sleeve(x, y, s=s):
            a = y / 0.5 * math.pi
            t = x + 0.5                          # 0 at the shoulder, 1 at the cuff
            rad = 0.07 + 0.01 * t + 0.012 * math.sin(a * 6 + t * 8)
            return (s * (0.31 + 0.14 * t) + rad * math.sin(a) * 0.7, rad * math.cos(a), 1.45 - 0.36 * t)
        parts.append(KP.sheet("%s_sleeve%d" % (name, s), 1.0, 1.0, 20, 24, mail, sleeve, thick=0.004))
    return KP.group(name, parts)


def chair(name="Chair", salt=0, wood=None):
    """A plain oak chair with a low back: four square legs, a board seat,
    two back posts with two rails. Front toward -Y, seat 0.46 high."""
    wood = wood or C.M("oak", age="dark", scale=2.0)
    p = [C.box_mesh(name + "_seat", (0.46, 0.42, 0.04), (0, 0, 0.46), wood)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            h = 0.46 if sy < 0 else 0.98
            p.append(C.box_mesh("%s_leg%d%d" % (name, sx, sy), (0.045, 0.045, h), (sx * 0.2, sy * 0.18, h / 2), wood))
    for z in (0.72, 0.92):
        p.append(C.box_mesh("%s_rail%d" % (name, int(z * 100)), (0.40, 0.03, 0.06), (0, 0.18, z), wood))
    for z in (0.15,):
        p.append(C.box_mesh(name + "_stretch", (0.40, 0.03, 0.03), (0, -0.18, z), wood))
    for o in p:
        C.bevel(o, 0.004)
    return KP.group(name, p)


def iron_key(name="Key", salt=0):
    """A heavy iron key lying flat: an oval bow, a round shank, a plain bit."""
    iron = C.M("iron", kind="forged")
    bow = KP.wire(name + "_bow", [(0.018 * math.cos(a), 0.012 * math.sin(a), 0.003) for a in
                                  [k / 20 * 2 * math.pi for k in range(20)]], 0.003, iron, cyclic=True)
    bow.location.x = -0.06
    sh = KP.wire(name + "_shank", [(-0.042, 0, 0.003), (0.05, 0, 0.003)], 0.003, iron)
    bit = C.box_mesh(name + "_bit", (0.014, 0.018, 0.004), (0.043, 0.011, 0.003), iron)
    return KP.group(name, [bow, sh, bit])


def hoof_prints(name, path, mat=None, spacing=0.42, salt=0, scatter=0.0, n_tracks=1, z=0.0):
    """Shallow U-shaped hoof dents along a 2-D path (list of (x, y)), in
    pairs left and right of the line. Each print is a dark dished shape with
    a lifted rim of sand. scatter > 0 jitters them (many horses)."""
    r = C.rng(salt)
    dark = mat or C.M("packed_earth", scale=0.9, val=0.45)
    rim = C.M("packed_earth", scale=0.9, val=1.5)
    # resample the path
    pts = [Vector((x, y, 0)) for x, y in path]
    L = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))
    out = []
    bm = bmesh.new()
    bm2 = bmesh.new()
    k = 0
    for tr in range(n_tracks):
        s = 0.0
        while s < L:
            # find the point at arc length s
            acc = 0.0
            for i in range(len(pts) - 1):
                seg = (pts[i + 1] - pts[i]).length
                if acc + seg >= s:
                    t = (s - acc) / seg
                    p = pts[i].lerp(pts[i + 1], t)
                    d = (pts[i + 1] - pts[i]).normalized()
                    break
                acc += seg
            side = Vector((-d.y, d.x, 0)) * (0.11 if k % 2 == 0 else -0.11)
            c = p + side + Vector((r.uniform(-1, 1), r.uniform(-1, 1), 0)) * scatter
            ang = math.atan2(d.y, d.x) + r.uniform(-0.2, 0.2) + (r.uniform(-1, 1) * 0.6 if scatter else 0)
            ca, sa = math.cos(ang), math.sin(ang)
            for (tgt, rad, h, wid) in ((bm, 0.058, z + 0.0035, 0.045), (bm2, 0.072, z + 0.0015, 0.024)):
                ring = []
                for j in range(14):
                    a = j / 13 * math.pi * 1.7 - math.pi * 0.85
                    u, v = rad * math.cos(a), rad * 0.9 * math.sin(a)
                    ring.append(tgt.verts.new((c.x + u * ca - v * sa, c.y + u * sa + v * ca, h)))
                inner = []
                for j in range(14):
                    a = j / 13 * math.pi * 1.7 - math.pi * 0.85
                    u, v = (rad - wid) * math.cos(a), (rad - wid) * 0.9 * math.sin(a)
                    inner.append(tgt.verts.new((c.x + u * ca - v * sa, c.y + u * sa + v * ca, h)))
                for j in range(13):
                    tgt.faces.new((ring[j], ring[j + 1], inner[j + 1], inner[j]))
            k += 1
            s += spacing * (0.5 if k % 2 else 1.5) * 0.5 + r.uniform(-0.03, 0.03)
    out.append(C.from_bmesh(name, bm, dark))
    out.append(C.from_bmesh(name + "_rim", bm2, rim))
    out[1].location.z -= 0.0005
    return out


def cloak_on_peg(name, peg_loc, colour=(0.12, 0.10, 0.08), length=1.1, salt=0, facing=0.0):
    """A wool cloak hanging from a peg on a wall (wall at -Y side of the peg
    point, the cloak hangs toward +Y... rotated by facing): gathered at the
    hood point, spreading into folds toward the hem."""
    r = C.rng(salt)
    ph = r.uniform(0, 6)

    def fn(x, y):
        t = (y + 0.5)                            # 0 at the top, 1 at the hem
        w = 0.06 + 0.42 * math.sqrt(t)
        fold = 0.06 * t * math.sin(x * 26 + ph) + 0.015 * math.sin(x * 61)
        return (x * w, 0.02 + fold + 0.05 * t * (1 - abs(x) * 1.6), -t * length)
    cl = KP.sheet(name, 1.0, 1.0, 36, 40, C.M("wool", colour=colour, scale=4.0), fn, thick=0.004)
    cl.location = peg_loc
    cl.rotation_euler = (0, 0, facing)
    return cl


def map_sheet(name, w, d, salt=0, tone=(0.55, 0.45, 0.30)):
    """A flat hand-drawn map sheet: parchment with faint brown lines (river
    wiggles, rows of humps, little squares), all illegible marks."""
    mat = C.M("parchment", ink=False, tone=tone)
    r = C.rng(salt)
    ph = r.uniform(0, 6)

    def fn(x, y):
        return (x, y, 0.0015 * math.sin(x / w * 7 + ph) + 0.003 * max(0.0, abs(y) / (d / 2) - 0.85) * 6)
    sh = KP.sheet(name, w, d, 24, 18, mat, fn, thick=0.0006)
    # ink marks as thin strokes just above the sheet
    ink = C.M("soft_ink", colour=(0.20, 0.13, 0.08), opacity=0.7)
    strokes = []
    for k in range(3):                           # rivers
        y0 = r.uniform(-d / 2.5, d / 2.5)
        pts = [(-w / 2 + w * i / 18, y0 + 0.03 * math.sin(i * 0.9 + k * 2 + ph), 0.0022) for i in range(19)]
        strokes.append(KP.wire("%s_river%d" % (name, k), pts, 0.0007, ink))
    for k in range(5):                           # rows of hill humps
        cx, cy = r.uniform(-w / 2.6, w / 2.6), r.uniform(-d / 2.6, d / 2.6)
        for j in range(4):
            pts = [(cx + j * 0.02 + 0.008 * math.cos(a), cy + 0.008 * math.sin(a), 0.0022) for a in
                   [i / 8 * math.pi for i in range(9)]]
            strokes.append(KP.wire("%s_h%d_%d" % (name, k, j), pts, 0.0006, ink))
    for k in range(4):                           # little squares
        cx, cy = r.uniform(-w / 2.6, w / 2.6), r.uniform(-d / 2.6, d / 2.6)
        s = 0.01
        strokes.append(KP.wire("%s_sq%d" % (name, k), [(cx - s, cy - s, 0.0022), (cx + s, cy - s, 0.0022), (cx + s, cy + s, 0.0022),
                                                      (cx - s, cy + s, 0.0022)], 0.0006, ink, cyclic=True))
    return KP.group(name, [sh] + strokes)


def open_ledger(name="Ledger", salt=0):
    """A leather-bound ledger lying open: two page blocks with ruled lines of
    illegible scribble, the cover boards showing at the edges."""
    lea = C.M("tack", tint=(0.30, 0.17, 0.09))
    page = C.M("paper", ink=True, tone=(0.62, 0.53, 0.36), lines=30.0, ink_amt=0.45)
    parts = []
    for s in (-1, 1):
        parts.append(C.box_mesh("%s_board%d" % (name, s), (0.20, 0.30, 0.006), (s * 0.104, 0, 0.003), lea))

        def fn(x, y, s=s):
            u = (x + 0.095) / 0.19 if s > 0 else (0.095 - x) / 0.19   # 0 at the spine
            return (x, y, 0.022 * math.sqrt(max(0.0, 1 - (1 - u) ** 2)) * (1.0 if u > 0.04 else u / 0.04))
        pg = KP.sheet("%s_pages%d" % (name, s), 0.19, 0.28, 24, 12, page, fn, thick=0.012)
        pg.location = (s * 0.098, 0, 0.007)
        parts.append(pg)
    return KP.group(name, parts)


def brush(name="Brush"):
    """A stiff dandy brush: an oak back with a strap, dense bristles."""
    oak = C.M("oak", age="worn", scale=4.0)
    back = C.box_mesh(name + "_back", (0.2, 0.07, 0.03), (0, 0, 0.045), oak)
    C.bevel(back, 0.01)
    r = C.rng(17)
    paths = []
    for k in range(700):
        x, y = r.uniform(-0.09, 0.09), r.uniform(-0.028, 0.028)
        paths.append([(x, y, 0.03), (x + r.uniform(-0.003, 0.003), y + r.uniform(-0.003, 0.003), 0.002)])
    bri = KD.strands(name + "_bristle", paths, 0.0007, C.M("horsehair", coat="black"))
    strap = KP.strip(name + "_strap", [(-0.09, -0.036, 0.05), (-0.05, -0.045, 0.075), (0.05, -0.045, 0.075), (0.09, -0.036, 0.05)],
                     0.03, 0.003, C.M("tack"), up=(0, 1, 0))
    return KP.group(name, [back, bri, strap])


def curry_comb(name="Curry"):
    """A plain iron curry comb: rows of toothed blades on a back plate and
    a short wooden handle."""
    iron = C.M("iron", kind="forged")
    parts = [C.box_mesh(name + "_plate", (0.12, 0.09, 0.006), (0, 0, 0.03), iron)]
    for j in range(4):
        y = -0.035 + j * 0.023
        parts.append(C.box_mesh("%s_blade%d" % (name, j), (0.115, 0.003, 0.025), (0, y, 0.015), iron))
    parts.append(KP.wire(name + "_handle", [(0.06, 0, 0.035), (0.13, 0, 0.04), (0.2, 0, 0.042)], 0.014,
                         C.M("oak", age="worn", scale=4.0)))
    return KP.group(name, parts)


def saddle(name="Saddle", salt=0):
    """A plain leather riding saddle of the period, seat along +X: a deep
    seat between a raised pommel (+X) and a high cantle (-X), skirts
    hanging down both sides, stirrup leathers with iron stirrups. Sits on
    a rail at z = 0 (the rail runs along X)."""
    lea = C.M("tack", tint=(0.42, 0.25, 0.13))

    def fn(x, y):
        # x along the seat (-0.25..0.25), y across, both skirts falling
        ax = abs(y)
        z = 0.03 + 0.10 * (x / 0.25) ** 4 * (1.0 if x > 0 else 1.6) - (ax - 0.08) * 1.25 * (ax > 0.08)
        yy = math.copysign(min(ax, 0.08) + max(0.0, ax - 0.08) * 0.35, y)
        return (x, yy, z - 0.02 * (y * 4) ** 2)
    sd = KP.sheet(name + "_seat", 0.52, 0.62, 30, 30, lea, fn, thick=0.02)
    parts = [sd]
    iron = C.M("iron", kind="forged")
    for s in (-1, 1):
        parts.append(KP.strip("%s_leather%d" % (name, s), [(0.02, s * 0.11, 0.0), (0.03, s * 0.14, -0.25), (0.03, s * 0.14, -0.48)],
                              0.03, 0.004, lea, up=(0, 1, 0)))
        st = KP.wire("%s_stirrup%d" % (name, s), [(0.03 + 0.055 * math.cos(a), s * 0.14, -0.55 + 0.07 * math.sin(a)) for a in
                                                  [k / 16 * 2 * math.pi for k in range(16)]], 0.006, iron, cyclic=True)
        parts.append(st)
    return KP.group(name, parts)


def halter(name="Halter", salt=0):
    """A rope-and-leather halter hung from a peg: a loop of noseband and a
    crown strap hanging in a long teardrop, a short lead tail."""
    lea = C.M("tack", tint=(0.38, 0.22, 0.12))
    r = C.rng(salt)
    pts = []
    for k in range(25):
        a = k / 24 * 2 * math.pi
        pts.append((0.06 * math.sin(a) * (0.6 + 0.4 * math.cos(a / 2)), 0.01 * math.sin(a * 3), -0.24 * (1 - math.cos(a)) / 2))
    loop = KP.strip(name + "_loop", pts, 0.022, 0.004, lea, up=(0, 1, 0))
    nose = KP.wire(name + "_nose", [(0.08 * math.cos(a), 0.05 * math.sin(a), -0.30) for a in [k / 18 * 2 * math.pi for k in range(18)]],
                   0.008, lea, cyclic=True)
    tail = KP.rope(name + "_lead", [(0, -0.05, -0.30), (0.01, -0.06, -0.45), (-0.02, -0.04, -0.60)], 0.007)
    return KP.group(name, [loop, nose, tail])


def hoof_pick(name="HoofPick"):
    """A forged iron hoof pick: a flat hooked point on a twisted shank with
    a ring at the end for hanging."""
    iron = C.M("iron", kind="forged")
    sh = KP.wire(name + "_shank", [(0, 0, 0), (0.0, 0, -0.10), (0.0, 0, -0.14), (0.02, 0, -0.165), (0.035, 0, -0.15)], 0.0045, iron)
    ring = KP.wire(name + "_ring", [(0.015 * math.cos(a), 0, 0.015 + 0.015 * math.sin(a)) for a in
                                    [k / 16 * 2 * math.pi for k in range(16)]], 0.003, iron, cyclic=True)
    return KP.group(name, [sh, ring])


def braid(name="Braid", L=0.32, salt=0, coat="black"):
    """A three-strand braided hank of horsehair, tied at both ends with
    turns of red-brown wool, loose tufts beyond the ties. Lies along X."""
    hair = C.M("horsehair", coat=coat)
    wool = C.M("wool", colour=(0.32, 0.08, 0.05), scale=8.0)
    r = C.rng(salt)
    parts = []
    for k in range(3):
        pts = [(-L / 2 + L * i / 40, 0.008 * math.sin(i / 40 * 14 * math.pi + k * 2.1), 0.012 + 0.006 * math.cos(i / 40 * 14 * math.pi + k * 2.1))
               for i in range(41)]
        parts.append(KP.wire("%s_s%d" % (name, k), pts, 0.0065, hair))
    for s in (-1, 1):
        parts.append(C.lathe("%s_tie%d" % (name, s), [(0, 0), (0.011, 0), (0.011, 0.016), (0, 0.016)], 16, wool, True))
        parts[-1].rotation_euler = (0, math.pi / 2, 0)
        parts[-1].location = (s * L / 2 - 0.008, 0, 0.012)
        paths = []
        for j in range(60):
            a = r.uniform(0, 2 * math.pi)
            ln = r.uniform(0.03, 0.07)
            paths.append([(s * L / 2, 0.006 * math.cos(a), 0.012 + 0.006 * math.sin(a)),
                          (s * (L / 2 + ln), 0.02 * math.cos(a) * ln / 0.05, 0.012 + 0.012 * math.sin(a) * ln / 0.05 - 0.004)])
        parts.append(KD.strands("%s_tuft%d" % (name, s), paths, 0.0005, hair))
    return KP.group(name, parts)


def sit_on(ob, z, xy=None):
    """Move a group so its lowest geometry rests at height z (and its
    footprint centre at xy, if given)."""
    bpy.context.view_layer.update()
    obs = [ob] + list(ob.children_recursive)
    pts = []
    for o in obs:
        if o.type == "MESH":
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
        elif o.type == "CURVE":
            pts += [o.matrix_world @ Vector(c) for c in o.bound_box]
    if not pts:
        return ob
    ob.location.z += z - min(p.z for p in pts)
    if xy is not None:
        cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2
        cy = (min(p.y for p in pts) + max(p.y for p in pts)) / 2
        ob.location.x += xy[0] - cx
        ob.location.y += xy[1] - cy
    return ob


def run(still_id, script_id, exposure, build_fn):
    """Standard scene main: parse args, reset, set up the render, call
    build_fn() (which lights the scene and returns the camera), save, log."""
    C.parse_args()
    C.reset()
    C.setup_render(*C.STILL_MASTER, exposure=exposure)
    build_fn()
    C.save_still(still_id)
    C.write_log(script_id)


def cam(lens, loc, target, focus_pt=None, fstop=None):
    f = (Vector(loc) - Vector(focus_pt)).length if focus_pt is not None else None
    return C.camera(lens, loc, target, focus=f, fstop=fstop)


def track_band(name, path, width=0.45, z=0.005, mat=None, salt=0):
    """A churned band of darker sand along a path of (x, y) points: what a
    horse's repeated passes leave, readable from a distance where single
    prints are too small. Pair with hoof_prints for close views."""
    mat = mat or C.M("packed_earth", scale=0.6, val=0.62)
    pts = [(x, y, z) for x, y in path]
    return KP.strip(name, pts, width, 0.002, mat, up=(0, 0, 1))


def office_desk(DX, DY, DH=0.78, name="Desk"):
    """The steward's oak desk (from S-D8): top centred at (DX, DY), height DH."""
    oak = C.M("oak", age="dark", scale=1.5)
    parts = [C.box_mesh(name + "Top", (1.6, 0.8, 0.07), (DX, DY, DH - 0.035), oak)]
    for sx in (-1, 1):
        parts.append(C.box_mesh("%sSide%d" % (name, sx), (0.07, 0.72, DH - 0.07), (DX + sx * 0.72, DY, (DH - 0.07) / 2), oak))
    parts.append(C.box_mesh(name + "Back", (1.4, 0.04, 0.5), (DX, DY + 0.34, DH - 0.32), oak))
    for p in parts:
        C.bevel(p, 0.006)
    return parts


def scroll_shelf(name, x0, y_wall, z, n=6, salt=0, w=1.1, facing=-1, axis="X"):
    """A wall shelf of rolled scrolls lying with their ends to the room."""
    oak = C.M("oak", age="dark")
    r = C.rng(salt)
    if axis == "X":
        C.box_mesh(name, (w, 0.26, 0.04), (x0 + w / 2, y_wall + facing * 0.13, z), oak)
    else:
        C.box_mesh(name, (0.26, w, 0.04), (y_wall + facing * 0.13, x0 + w / 2, z), oak)
    for j in range(n):
        rl = C.lathe("%s_r%d" % (name, j), [(0, 0), (0.024, 0), (0.024, 0.24), (0, 0.24)], 16,
                     C.M("parchment", tone=r.choice([(0.62, 0.52, 0.34), (0.55, 0.46, 0.30), (0.68, 0.58, 0.40)])), True)
        u = x0 + 0.08 + j * (w - 0.16) / max(1, n - 1)
        if axis == "X":
            rl.rotation_euler = (math.pi / 2, 0, math.radians(r.uniform(-10, 10)))
            rl.location = (u, y_wall + facing * 0.02, z + 0.044)
        else:
            rl.rotation_euler = (0, math.pi / 2 * (-facing), math.radians(r.uniform(-10, 10)))
            rl.location = (y_wall + facing * 0.02, u, z + 0.044)


def wreath(name, R=0.13, salt=0, mat=None):
    """A wreath of oak leaves: small leaf blades set round a ring."""
    mat = mat or C.M("foliage", colour=(0.10, 0.20, 0.06))
    r = C.rng(salt)
    parts = [KP.wire(name + "_ring", [(R * math.cos(a), R * math.sin(a), 0.012) for a in [k / 24 * 2 * math.pi for k in range(24)]],
                     0.012, C.M("bark"), cyclic=True)]
    for k in range(46):
        a = k / 46 * 2 * math.pi + r.uniform(-0.05, 0.05)
        rr = R + r.uniform(-0.02, 0.02)
        L = r.uniform(0.045, 0.06)
        t = Vector((-math.sin(a), math.cos(a), 0))
        out = Vector((math.cos(a), math.sin(a), 0))
        base = Vector((rr * math.cos(a), rr * math.sin(a), 0.016 + r.uniform(0, 0.01)))
        tip = base + (t * 0.7 + out * r.uniform(-0.6, 0.6)).normalized() * L
        mid = (base + tip) / 2 + Vector((0, 0, 0.006))
        parts.append(KP.strip("%s_leaf%d" % (name, k), [tuple(base), tuple(mid), tuple(tip)], 0.022, 0.001, mat))
    return KP.group(name, parts)


def torch_pole(name, loc, h=2.1, glow=1.0, salt=0):
    """An iron torch pole stuck in the ground, a burning pitch head on top."""
    x, y = loc
    iron = C.M("iron", kind="forged")
    p = [KP.wire(name + "_pole", [(x, y, 0), (x, y, h)], 0.018, iron)]
    p.append(C.lathe(name + "_cup", [(0, 0), (0.05, 0), (0.07, 0.10), (0, 0.10)], 16, iron, True))
    p[-1].location = (x, y, h - 0.02)
    C.flame_mesh(name + "_flame", (x, y, h + 0.07), height=0.2, width=0.055, strength=0.35)
    lt = C.fire_light(name + "_light", (x, y, h + 0.25), 45.0 * glow, 0.12, (1.0, 0.52, 0.2))
    lt.visible_camera = False
    return p


def flat_sword(name, salt=0):
    """A sword in its leather scabbard laid flat, along X (grip toward -X)."""
    lea = C.M("tack", tint=(0.28, 0.15, 0.08))
    p = [C.box_mesh(name + "_scab", (0.78, 0.055, 0.022), (0.32, 0, 0.011), lea)]
    C.bevel(p[0], 0.008)
    p.append(C.box_mesh(name + "_cross", (0.03, 0.2, 0.025), (-0.08, 0, 0.0125), C.M("iron")))
    p.append(KP.wire(name + "_grip", [(-0.1, 0, 0.014), (-0.24, 0, 0.014)], 0.014, C.M("worn_leather")))
    p.append(C.lathe(name + "_pommel", [(0, 0), (0.025, 0), (0.025, 0.02), (0, 0.02)], 16, C.M("iron"), True))
    p[-1].rotation_euler = (0, math.pi / 2, 0)
    p[-1].location = (-0.26, 0, 0.014)
    return KP.group(name, p)
