"""Props kit: every satchel prop in ART.md 4.2 is modelled here once, so the
same object appears in its scene still and in its cutout.

Each prop function builds the object at the world origin, resting on z = 0,
and returns its root object (children parented to it). Units are metres.

Batch 1: worn_travel_bag, broken_lead_rope, golden_ladle, silver_medallion,
plus the scene objects batch 1 shares with later props: messenger_satchel,
sealed_scroll, charcoal_scrap, pork_barrel.

Shared geometry helpers (wire, strip, rope) live here too; kit_dressing
imports them.
"""
import math

import bpy
import bmesh
from mathutils import Vector, Matrix, noise

import common as C


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def group(name, children, loc=(0, 0, 0), rot_z=0.0):
    root = bpy.data.objects.new(name, None)
    C.link(root)
    for ch in children:
        ch.parent = root
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    return root


def place(ob, loc, rot_z=0.0, tilt=(0.0, 0.0), scale=1.0):
    ob.location = Vector(loc)
    ob.rotation_euler = (tilt[0], tilt[1], rot_z)
    ob.scale = (scale, scale, scale)
    return ob


def wire(name, pts, radius, mat, cyclic=False, smooth=True, res=4, taper=None, bevel_res=4):
    """A round wire/tube along points (curve with a round bevel), converted
    to a mesh. taper: list of radius multipliers per point."""
    cd = bpy.data.curves.new(name, "CURVE")
    cd.dimensions = "3D"
    cd.resolution_u = res
    cd.bevel_depth = radius
    cd.bevel_resolution = bevel_res
    cd.use_fill_caps = True
    sp = cd.splines.new("NURBS" if smooth else "POLY")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
        if taper:
            sp.points[i].radius = taper[i]
    sp.use_cyclic_u = cyclic
    if smooth:
        sp.use_endpoint_u = not cyclic
        sp.order_u = 3 if len(pts) >= 3 else 2
    ob = bpy.data.objects.new(name, cd)
    C.link(ob)
    ob.data.materials.append(mat if isinstance(mat, bpy.types.Material) else C.M(mat))
    return _to_mesh(ob)


def _to_mesh(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    new = bpy.data.objects.new(ob.name, me)
    C.link(new)
    new.matrix_world = ob.matrix_world
    bpy.data.objects.remove(ob)
    for p in new.data.polygons:
        p.use_smooth = True
    return new


def strip(name, pts, width, thick, mat, up=(0, 0, 1), twist=None, smooth=True):
    """A flat strap along pts: width across `up` x tangent, thickness along
    the strap's normal. up may be a function(i, t) giving the side vector."""
    n = len(pts)
    P = [Vector(p) for p in pts]
    verts, faces = [], []
    for i in range(n):
        t = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        u = Vector(up(i, i / max(1, n - 1))) if callable(up) else Vector(up)
        side = t.cross(u)
        if side.length < 1e-6:
            side = t.orthogonal()
        side.normalize()
        nrm = side.cross(t).normalized()
        for a in (-1, 1):
            for b in (-1, 1):
                verts.append(P[i] + side * (a * width / 2) + nrm * (b * thick / 2))
    for i in range(n - 1):
        o, q = 4 * i, 4 * (i + 1)
        # corners: 0 (-,-) 1 (-,+) 2 (+,-) 3 (+,+)
        faces += [(o + 1, o + 3, q + 3, q + 1), (o + 0, q + 0, q + 2, o + 2),
                  (o + 0, o + 1, q + 1, q + 0), (o + 2, q + 2, q + 3, o + 3)]
    faces += [(0, 2, 3, 1), (4 * (n - 1), 4 * (n - 1) + 1, 4 * (n - 1) + 3, 4 * (n - 1) + 2)]
    ob = C.mesh_object(name, verts, faces, mat, False)
    if smooth and thick > 0.0008:
        C.add_mod(ob, "BEVEL", width=thick * 0.35, segments=2, limit_method="ANGLE")
        ob.data.shade_smooth()
        try:
            ob.data.set_sharp_from_angle(angle=math.radians(50))
        except Exception:
            pass
    return ob


def catmull(pts, per=8):
    """Smooth a polyline (Catmull-Rom), per samples per segment."""
    P = [Vector(p) for p in pts]
    out = []
    for i in range(len(P) - 1):
        p0 = P[max(i - 1, 0)]
        p1, p2 = P[i], P[i + 1]
        p3 = P[min(i + 2, len(P) - 1)]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-1])
    return out


def _frame_along(P):
    """Parallel-transport frames along a polyline: list of (tangent, n, b)."""
    out = []
    t0 = (P[1] - P[0]).normalized()
    n0 = t0.orthogonal().normalized()
    for i in range(len(P)):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        n0 = (n0 - t * n0.dot(t)).normalized()
        out.append((t, n0.copy(), t.cross(n0).normalized()))
    return out


def rope(name, path, radius=0.007, mat="rope", strands=3, twist=3.2, fray_end=None, fray_len=0.06,
         salt=0, per=10):
    """A laid rope: `strands` strands twisted round a smooth path.
    twist = turns per 10 cm. fray_end: None, 'start' or 'end' - that end
    comes undone into loose strands and a spray of fibres.
    Returns a parent empty with the strands and fibres."""
    r = C.rng(salt)
    mat = mat if isinstance(mat, bpy.types.Material) else C.M(mat) if isinstance(mat, str) else mat
    P0 = catmull(path, per)
    L0 = [0.0]
    for i in range(1, len(P0)):
        L0.append(L0[-1] + (P0[i] - P0[i - 1]).length)
    # resample evenly along the length, fine enough for the twist: at least
    # 14 points per turn of a strand, or the helix zigzags like a spring
    step = min(0.1 / max(twist, 0.1) / 14.0, 0.01)
    total = L0[-1]
    m = max(2, int(total / step) + 1)
    P, j = [], 0
    for k in range(m):
        d = total * k / (m - 1)
        while j < len(L0) - 2 and L0[j + 1] < d:
            j += 1
        f = (d - L0[j]) / max(1e-9, L0[j + 1] - L0[j])
        P.append(P0[j].lerp(P0[j + 1], min(1.0, max(0.0, f))))
    L = [total * k / (m - 1) for k in range(m)]
    F = _frame_along(P)
    sr = radius * 0.55
    parts = []
    for s in range(strands):
        ph = 2 * math.pi * s / strands
        pts = []
        for i, p in enumerate(P):
            t, nn, bb = F[i]
            a = ph + L[i] / 0.1 * twist * 2 * math.pi
            off = radius * 0.5
            if fray_end:
                # distance into the fray from the frayed tip
                d = (total - L[i]) if fray_end == "end" else L[i]
                if d < fray_len:
                    k = 1 - d / fray_len
                    off += k * k * radius * (2.5 + 1.5 * r.random())
                    a = ph + (L[i] / 0.1 * twist * 2 * math.pi) * (1 - k * 0.7)
            pts.append(p + (nn * math.cos(a) + bb * math.sin(a)) * off)
        if fray_end:
            # each strand snapped at a different point inside the fray
            cut = int(len(pts) * (fray_len / total) * r.uniform(0.0, 0.8))
            pts = pts[:len(pts) - cut] if fray_end == "end" else pts[cut:]
        for pp in pts:
            pp.z = max(pp.z, sr * 0.9)
        parts.append(wire("%s_s%d" % (name, s), pts, sr, mat, res=1, bevel_res=3))
    if fray_end:
        # loose fibres: thin wavy hairs from the tip, spreading
        idx = len(P) - 1 if fray_end == "end" else 0
        tip, (t, nn, bb) = P[idx], F[idx]
        if fray_end == "start":
            t = -t
        # step back into the rope a little so fibres come out of the strands
        back = max(1, int(fray_len * 0.3 / (total / (len(P) - 1))))
        base_i = max(0, idx - back) if fray_end == "end" else min(len(P) - 1, back)
        base = P[base_i]
        for k in range(220):
            a = r.uniform(0, 2 * math.pi)
            spread = r.uniform(0.3, 1.0)
            ln = fray_len * r.uniform(0.35, 1.3)
            d = (t + (nn * math.cos(a) + bb * math.sin(a)) * spread * r.uniform(0.4, 1.0)).normalized()
            start = base + (nn * math.cos(a) + bb * math.sin(a)) * radius * r.uniform(0.2, 0.9)
            pts = []
            for j in range(6):
                u = j / 5
                wob = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * radius * 0.6 * u
                pp = start + d * ln * u + wob
                pp.z = max(pp.z, 0.0004)              # fibres rest on the ground, never through it
                pts.append(pp)
            parts.append(wire("%s_f%d" % (name, k), pts, r.uniform(0.00025, 0.0005), mat, res=3, bevel_res=1))
    root = group(name, parts)
    return root


def _bm_box(bm, size, center):
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res["verts"]
    bmesh.ops.scale(bm, vec=Vector(size), verts=vs)
    bmesh.ops.translate(bm, vec=Vector(center), verts=vs)
    return vs


def displace(ob, strength, scale, salt=0, kind="CLOUDS", levels=2, apply=True):
    """Noise displacement (creases, lumps, hand-made wobble)."""
    if levels:
        C.subsurf(ob, levels)
    tex = bpy.data.textures.new(ob.name + "_dtex", kind)
    if kind == "CLOUDS":
        tex.noise_scale = scale
        tex.noise_depth = 3
        tex.noise_basis = "ORIGINAL_PERLIN"
    elif kind == "VORONOI":
        tex.noise_scale = scale
    m = ob.modifiers.new("Disp", "DISPLACE")
    m.texture = tex
    m.strength = strength
    m.mid_level = 0.5
    m.texture_coords = "GLOBAL"
    # different noise per object: move the texture space with the salt
    off = bpy.data.objects.new(ob.name + "_doff", None)
    C.link(off)
    off.location = (salt * 3.17 % 7, salt * 5.31 % 7, salt * 1.93 % 7)
    m.texture_coords = "OBJECT"
    m.texture_coords_object = off
    if apply:
        C.apply_all(ob)
        bpy.data.objects.remove(off)
    return ob


# --------------------------------------------------------------------------
# metal bits
# --------------------------------------------------------------------------
def buckle(name, w=0.026, h=0.032, r=0.0022, mat="brass"):
    """A plain rectangular buckle frame with a centre bar and tongue, lying
    in the XZ plane (facing -Y), centred on the origin."""
    m = C.M(mat) if isinstance(mat, str) else mat
    c = 0.004
    pts = [(-w / 2 + c, 0, -h / 2), (w / 2 - c, 0, -h / 2), (w / 2, 0, -h / 2 + c), (w / 2, 0, h / 2 - c),
           (w / 2 - c, 0, h / 2), (-w / 2 + c, 0, h / 2), (-w / 2, 0, h / 2 - c), (-w / 2, 0, -h / 2 + c)]
    fr = wire(name + "_frame", pts, r, m, cyclic=True, smooth=False, bevel_res=3)
    bar = wire(name + "_bar", [(-w / 2, 0, 0), (w / 2, 0, 0)], r * 0.85, m, smooth=False)
    tg = wire(name + "_tongue", [(0, 0, 0), (0, -0.002, h * 0.25), (0, -0.0035, h / 2 + 0.001)],
              r * 0.7, m, smooth=True)
    return group(name, [fr, bar, tg])


# --------------------------------------------------------------------------
# P-worn-travel-bag
# --------------------------------------------------------------------------
def worn_travel_bag(name="TravelBag", salt=11, strap="slack"):
    """A boy's medieval satchel of soft, scuffed brown leather, half empty
    and slumped: a sack-like body whose top sags and leans back, one long
    flap draped over the front with a rounded end, shut by a leather loop
    over a carved wooden toggle, a plain shoulder strap stitched to the side
    seams. No metal anywhere. strap: 'slack' (lying on the ground behind
    and beside it) or 'arched' (standing up in a loose loop). About 32 cm
    wide, 22 cm tall, 11 cm deep. Front faces -Y, rests on z = 0."""
    W, H, D = 0.32, 0.22, 0.11
    lea = C.M("worn_leather")
    r = C.rng(salt)
    # --- body: a fine box pushed into a soft, slumped sack
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=14, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z + 0.5          # x,y in -0.5..0.5, z 0..1
        # round the section into a pillow: corners pulled in, faces bowed out
        rx = 1.0 - 0.10 * (2 * y) ** 2
        ry = 1.0 - 0.18 * (2 * x) ** 4
        X, Y, Z = x * W * rx, y * D * ry, z * H
        # fuller at the bottom where the contents settle, gathered at the top
        Y *= 1.0 + 0.35 * (1 - z) ** 2 - 0.45 * z ** 2
        X *= 1.0 + 0.05 * (1 - z)
        # the top sags in the middle and the whole bag leans back on itself
        Z -= 0.045 * (1 - (2 * x) ** 2) * z ** 2
        Y += 0.03 * z ** 2
        # vertical slump creases down the front and back
        cr = math.sin(x * 23.0 + 1.3) * math.sin(x * 9.0 + 0.4)
        Y += (0.006 * cr * z * (1.0 if y < 0 else -0.7))
        # sits on its base: the bottom is flat, not rounded
        Z = max(Z, 0.0) + (0.006 if z == 0 else 0.0)
        v.co = Vector((X, Y, Z))
    body = C.from_bmesh(name + "_body", bm, lea, True)
    C.subsurf(body, 1)
    C.apply_all(body)
    displace(body, 0.010, 0.07, salt, levels=0)      # lumps of what is packed
    displace(body, 0.006, 0.022, salt + 1, levels=0)  # creases in the leather
    displace(body, 0.002, 0.008, salt + 5, levels=0)  # fine wrinkling
    for v in body.data.vertices:
        v.co.z = max(v.co.z, 0.0)
    # --- flap: a sheet laid over the top and down the front, shrunk onto
    # the body so it drapes over the lumps, its end rounded like a tongue
    hw = W * 0.47
    nx, ny = 24, 30
    verts, faces = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u = -1 + 2 * i / nx
            reach = 1.0 - 0.32 * abs(u) ** 3.5            # rounded end
            s = j / ny * reach
            x = u * hw
            if s < 0.3:                                    # across the top, back to front
                t = s / 0.3
                y, z = D * 0.6 - t * D * 1.3, H + 0.05
            else:                                          # down the front
                t = (s - 0.3) / 0.7
                y, z = -D * 0.75, H + 0.05 - t * H * 0.72
            verts.append((x, y, z))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    flap = C.mesh_object(name + "_flap", verts, faces, lea, True)
    sw = flap.modifiers.new("Wrap", "SHRINKWRAP")
    sw.target = body
    sw.wrap_method = "NEAREST_SURFACEPOINT"
    sw.offset = 0.0035
    C.apply_all(flap)
    # the free end stands a little off the body, as stiff leather does
    for k, v in enumerate(flap.data.vertices):
        j = k // (nx + 1)
        if j > ny - 6:
            v.co.y -= 0.0012 * (j - (ny - 6)) ** 1.3
    C.add_mod(flap, "SOLIDIFY", thickness=0.0035, offset=1.0)
    C.subsurf(flap, 1)
    C.apply_all(flap)
    displace(flap, 0.0025, 0.025, salt + 2, levels=0)
    parts = [body, flap]
    dark = C.M("worn_leather", tint=(0.20, 0.10, 0.045))
    # --- closure: a carved wooden toggle stitched to the body on a leather
    # patch, and a thong loop from the flap's end round it
    fz = min(v.co.z for v in flap.data.vertices)
    tz = fz - 0.018
    ty = min((v.co.y for v in body.data.vertices if abs(v.co.x) < 0.01 and abs(v.co.z - tz) < 0.01), default=-D * 0.6)
    patch = C.box_mesh(name + "_patch", (0.03, 0.004, 0.022), (0, ty - 0.001, tz), dark)
    C.add_mod(patch, "BEVEL", width=0.004, segments=3, limit_method="NONE")
    C.apply_all(patch)
    tog = C.lathe(name + "_toggle", [(0, -0.026), (0.0040, -0.025), (0.0060, -0.014), (0.0064, 0.0),
                                      (0.0060, 0.014), (0.0040, 0.025), (0, 0.026)], 14,
                  C.M("oak", age="worn"), True)
    tog.rotation_euler = (0, math.pi / 2, math.radians(4))
    tog.location = (0.002, ty - 0.010, tz)
    displace(tog, 0.0006, 0.01, salt + 3, levels=1)
    parts += [patch, tog]
    # the thong: from under the flap's end, down and round the toggle
    ly = ty - 0.004
    ly -= 0.003
    loop = [(-0.006, ly + 0.002, fz + 0.012), (-0.007, ly - 0.002, fz), (-0.0075, ly - 0.010, tz + 0.004),
            (-0.005, ly - 0.014, tz - 0.006), (0.0, ly - 0.013, tz - 0.009), (0.005, ly - 0.014, tz - 0.006),
            (0.0075, ly - 0.010, tz + 0.004), (0.007, ly - 0.002, fz), (0.006, ly + 0.002, fz + 0.012)]
    parts.append(wire(name + "_thong", loop, 0.0026, dark, smooth=True))
    # --- shoulder strap, stitched to each side seam over a leather tab
    sw_ = 0.028
    if strap == "arched":
        pts = [(-W * 0.50, 0.0, H * 0.62), (-W * 0.58, 0.01, H + 0.06), (-W * 0.44, 0.03, H + 0.20),
               (-W * 0.05, 0.05, H + 0.25), (W * 0.30, 0.04, H + 0.19), (W * 0.54, 0.01, H + 0.06),
               (W * 0.50, 0.0, H * 0.62)]
        up = lambda i, t: (0, 1, 0)
    else:
        pts = [(-W * 0.50, 0.0, H * 0.62), (-W * 0.56, 0.03, H * 0.80), (-W * 0.50, 0.11, H * 0.70),
               (-W * 0.40, 0.20, 0.03), (-W * 0.15, 0.27, 0.004), (W * 0.20, 0.29, 0.004),
               (W * 0.52, 0.22, 0.004), (W * 0.66, 0.09, 0.006), (W * 0.60, 0.0, H * 0.35),
               (W * 0.50, 0.0, H * 0.62)]
        up = lambda i, t: (0, 0, 1) if 0.25 < t < 0.8 else (0, 1, 0)
    pts = [(x + r.uniform(-0.004, 0.004), y + r.uniform(-0.004, 0.004), z) for (x, y, z) in pts]
    st = strip(name + "_strap", catmull(pts, 7), sw_, 0.0045, C.M("worn_leather", tint=(0.24, 0.12, 0.055)), up=up)
    displace(st, 0.0012, 0.02, salt + 4, levels=0)
    parts.append(st)
    for s in (-1, 1):
        sx = max((abs(v.co.x) for v in body.data.vertices if abs(v.co.z - H * 0.62) < 0.01 and abs(v.co.y) < 0.02),
                 default=W * 0.5)
        tab = C.box_mesh(name + "_tab%d" % s, (0.006, 0.036, 0.06), (s * (sx + 0.001), 0, H * 0.60), dark)
        C.add_mod(tab, "BEVEL", width=0.0025, segments=2, limit_method="NONE")
        C.apply_all(tab)
        parts.append(tab)
    return group(name, parts)


# --------------------------------------------------------------------------
# messenger satchel (scene START: on a peg by the stair arch)
# --------------------------------------------------------------------------
def messenger_satchel(name="MsgSatchel", salt=21):
    """A flatter, darker satchel than the travel bag, hanging by its strap:
    the strap rises to a point at z = 0.42 above the bag top (hang it from
    a peg there). Front faces -Y."""
    W, H, D = 0.30, 0.26, 0.06
    lea = C.M("tack", tint=(0.36, 0.22, 0.13))
    bm = bmesh.new()
    _bm_box(bm, (W, D, H), (0, 0, H / 2))
    body = C.from_bmesh(name + "_body", bm, lea)
    C.add_mod(body, "BEVEL", width=0.02, segments=3, limit_method="NONE")
    C.subsurf(body, 2)
    C.apply_all(body)
    displace(body, 0.004, 0.04, salt, levels=0)
    flap = C.box_mesh(name + "_flap", (W * 0.98, 0.006, H * 0.6), (0, -D / 2 - 0.004, H * 0.68), lea)
    C.add_mod(flap, "BEVEL", width=0.012, segments=3, limit_method="NONE")
    C.subsurf(flap, 1)
    C.apply_all(flap)
    pts = [(-W / 2, 0, H * 0.85), (-W * 0.3, 0, H + 0.2), (0, 0, H + 0.42), (W * 0.3, 0, H + 0.2), (W / 2, 0, H * 0.85)]
    st = strip(name + "_strap", catmull(pts, 6), 0.026, 0.004, lea, up=(0, 1, 0))
    return group(name, [body, flap, st])


# --------------------------------------------------------------------------
# P-broken-lead-rope
# --------------------------------------------------------------------------
def broken_lead_rope(name="LeadRope", salt=31, layout="curl", colour=(0.52, 0.40, 0.24)):
    """About 1.3 m of coarse tan hemp lead rope, snapped: one end a ragged
    spray of loose strands and fibres, the other a whipped end (a plain
    binding of twine). layout: 'curl' (a loose coil lying on the ground,
    for the cutout) or 'loose' (a lazy S with the frayed end toward -Y, for
    the scene). Rests on z = 0."""
    R = 0.012
    r = C.rng(salt)
    if layout == "curl":
        # a loose, open loop: whipped end at the back right, round the loop,
        # crossing over itself, the snapped end trailing to the front left
        k = 0.7
        pts = [(0.30 * k, 0.20 * k, R), (0.16 * k, 0.25 * k, R), (-0.02 * k, 0.22 * k, R), (-0.14 * k, 0.10 * k, R),
               (-0.12 * k, -0.04 * k, R), (0.0, -0.10 * k, R), (0.13 * k, -0.05 * k, R), (0.15 * k, 0.07 * k, R * 2.6),
               (0.06 * k, 0.14 * k, R), (-0.06 * k, 0.05 * k, R * 2.4), (-0.16 * k, -0.10 * k, R),
               (-0.24 * k, -0.22 * k, R)]
    else:
        pts = [(0.45, 0.35, R), (0.30, 0.40, R), (0.10, 0.30, R), (0.05, 0.12, R), (0.16, 0.0, R),
               (0.20, -0.14, R), (0.06, -0.26, R), (-0.08, -0.30, R)]
    # small sag/lift so it does not look laid with a ruler
    pts = [(x + r.uniform(-0.004, 0.004), y + r.uniform(-0.004, 0.004), z) for (x, y, z) in pts]
    rp = rope(name + "_rope", pts, R, C.M("rope", colour=colour), 3, 2.0, fray_end="end",
              fray_len=0.09, salt=salt, per=12)
    # whipping at the start: a short binding of darker twine
    P = catmull(pts, 12)
    F = _frame_along(P)
    wraps = []
    for k in range(10):
        i = 3 + k
        if i >= len(P):
            break
        t, nn, bb = F[i]
        ring = [P[i] + (nn * math.cos(a) + bb * math.sin(a)) * R * 1.05 for a in
                [j / 10 * 2 * math.pi for j in range(10)]]
        wraps.append(wire("%s_whip%d" % (name, k), ring, 0.0011, C.M("rope", colour=(0.30, 0.22, 0.14)),
                          cyclic=True, smooth=True))
    return group(name, [rp] + wraps)


# --------------------------------------------------------------------------
# P-golden-ladle
# --------------------------------------------------------------------------
def golden_ladle(name="GoldenLadle", salt=45):
    """A gold ladle worked by hand: a deep hemispherical bowl about 10 cm
    across with a thickened rolled rim, a thick round handle riveted at the
    rim, rising steeply then sweeping out to a hooked end for hanging it on
    a pot. The surface is hammered: soft facets catch the light. About
    32 cm long. Built standing (bowl at the origin, bowl bottom on z = 0,
    handle toward +X); props.py lays it on its side."""
    gold = C.M("gold", hammer=1.0)
    R, T = 0.05, 0.0028
    prof = []
    for i in range(18):
        a = (i / 17) * (math.pi / 2)
        prof.append((R * math.sin(a), R - R * math.cos(a)))
    # rolled rim: round over the top edge, then back down inside
    rim = [(R + 0.0018, R + 0.0010), (R + 0.0012, R + 0.0030), (R - 0.0012, R + 0.0034), (R - T, R + 0.0012)]
    inner = [((R - T) * math.sin(a), R - (R - T) * math.cos(a) + T * 0.0)
             for a in [(i / 17) * (math.pi / 2) for i in range(17, -1, -1)]]
    bowl = C.lathe(name + "_bowl", prof + rim + inner[1:], 72, gold, True, jitter=0.012, salt=salt)
    displace(bowl, 0.0006, 0.006, salt, levels=1)   # hand-raised: not quite true
    # handle: thick and round, thinning to the hook
    pts = [(R * 0.86, 0, R * 0.80), (R + 0.004, 0, R + 0.012), (R + 0.016, 0, R + 0.05),
           (R + 0.040, 0, R + 0.11), (R + 0.080, 0, R + 0.17), (R + 0.130, 0, R + 0.215),
           (R + 0.180, 0, R + 0.240), (R + 0.215, 0, R + 0.243), (R + 0.236, 0, R + 0.228),
           (R + 0.240, 0, R + 0.205), (R + 0.228, 0, R + 0.188), (R + 0.211, 0, R + 0.190)]
    taper = [1.25, 1.15, 1.0, 0.95, 0.9, 0.88, 0.85, 0.8, 0.75, 0.7, 0.66, 0.62]
    handle = wire(name + "_handle", pts, 0.0072, gold, smooth=True, res=10, taper=taper, bevel_res=6)
    # squash the section a little: hammered flat-oval, not drawn wire
    for v in handle.data.vertices:
        v.co.y *= 0.82
    displace(handle, 0.0004, 0.01, salt + 1, levels=0)
    # where it is riveted to the bowl: a small flattened plate and two rivets
    plate = C.box_mesh(name + "_plate", (0.010, 0.016, 0.022), (R + 0.0015, 0, R * 0.80), gold)
    C.add_mod(plate, "BEVEL", width=0.003, segments=3, limit_method="NONE")
    C.apply_all(plate)
    rivets = []
    for k, z in enumerate((R * 0.70, R * 0.90)):
        rv = C.lathe("%s_rivet%d" % (name, k), [(0, 0), (0.0022, 0.0), (0.0018, 0.0012), (0, 0.0016)], 12, gold)
        rv.rotation_euler = (0, math.pi / 2, 0)
        rv.location = (R + 0.0065, 0, z)
        rivets.append(rv)
    return group(name, [bowl, handle, plate] + rivets)


# --------------------------------------------------------------------------
# P-silver-medallion
# --------------------------------------------------------------------------
def _relief(name, outline, h, mat, salt=0):
    """A low, softened relief from a closed 2D outline (x, y): extruded,
    bevelled and smoothed so it reads worn, as struck metal does after
    years of handling."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0.0)) for (x, y) in outline]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z = h
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ob = C.from_bmesh(name, bm, mat, True)
    C.add_mod(ob, "BEVEL", width=h * 0.6, segments=4, limit_method="NONE")
    C.apply_all(ob)
    C.subsurf(ob, 1)
    C.apply_all(ob)
    return ob


def silver_medallion(name="SilverMedallion", ribbon=True, salt=41):
    """An old silver medallion, hand-struck, about 5.5 cm across: a slightly
    irregular, thick flan, a plain raised rim, a ring of pellets inside it
    and a worn cross with flared arms in the field, all soft with wear and
    tarnished dark in the recesses. A rough hand-bent loop at the top holds
    a dark leather cord that lies in a loose loop. No lettering. Lies on
    z = 0, face up, loop toward +Y. (ribbon=True keeps the old call
    signature: it now means the cord.)"""
    ag = C.M("silver", tarnish=0.9)
    r = C.rng(salt)
    R, T = 0.0275, 0.0030
    # the flan: struck off-round, its edge thicker in places
    ph = [r.uniform(0, 6.28) for _ in range(4)]
    segs = 96

    def rad(a):
        return R * (1.0 + 0.020 * math.sin(2 * a + ph[0]) + 0.012 * math.sin(3 * a + ph[1])
                    + 0.008 * math.sin(7 * a + ph[2]))
    prof = [(0, 0), (0.97, 0), (1.0, 0.25), (1.0, 0.75), (0.985, 1.0), (0.93, 1.12), (0.86, 1.10),
            (0.82, 0.95), (0.0, 0.95)]
    verts, faces = [], []
    n = len(prof)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        rr = rad(a)
        tw = 1.0 + 0.12 * math.sin(a + ph[3])            # unevenly thick flan
        for (pr, pz) in prof:
            verts.append((pr * rr * math.cos(a), pr * rr * math.sin(a), pz * T * tw))
    for i in range(segs):
        j = (i + 1) % segs
        for k in range(n - 1):
            faces.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    c0 = len(verts)
    verts.append((0, 0, 0))
    verts.append((0, 0, 0.95 * T))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((j * n, i * n, c0))
        faces.append((i * n + n - 1, j * n + n - 1, c0 + 1))
    disc = C.mesh_object(name + "_disc", verts, faces, ag, True)
    displace(disc, 0.0002, 0.004, salt, levels=1)
    ft = 0.95 * T
    parts = [disc]
    # a cross with flared arms (cross pattee), struck a little off centre
    cx, cy = r.uniform(-0.0012, 0.0012), r.uniform(-0.0012, 0.0012)
    L, w0, w1 = R * 0.60, 0.0026, 0.0054
    for k in range(4):
        # each arm its own convex wedge, overlapping at the centre
        a = k * math.pi / 2 + r.uniform(-0.015, 0.015)
        ca, sa = math.cos(a), math.sin(a)

        def P(u, v):
            return (cx + u * ca - v * sa, cy + u * sa + v * ca)
        arm = _relief("%s_arm%d" % (name, k), [P(-w0, -w0), P(L, -w1), P(L * 1.03, 0.0), P(L, w1), P(-w0, w0)],
                      0.0015, ag, salt + k)
        arm.location.z = ft - 0.0003
        parts.append(arm)
    # pellet border inside the rim, uneven as each punch was
    for k in range(36):
        a = 2 * math.pi * k / 36 + r.uniform(-0.03, 0.03)
        pr = 0.0008 * r.uniform(0.8, 1.15)
        pl = C.lathe("%s_pel%d" % (name, k), [(0, 0), (pr, 0), (pr * 0.8, pr * 0.6), (0, pr * 0.75)], 8, ag, True)
        rr = rad(a) * 0.76
        pl.location = (rr * math.cos(a), rr * math.sin(a), ft - 0.0002)
        parts.append(pl)
    # a hand-bent loop of thick silver wire, ends tucked into a small lug
    top = rad(math.pi / 2)
    lug = C.box_mesh(name + "_lug", (0.006, 0.005, 0.0026), (0, top + 0.0012, T * 0.5), ag)
    C.add_mod(lug, "BEVEL", width=0.0012, segments=3, limit_method="NONE")
    C.apply_all(lug)
    parts.append(lug)
    lp = [(0.0042 * math.cos(a) + r.uniform(-0.0002, 0.0002), top + 0.0050 + 0.0045 * math.sin(a), T * 0.5)
          for a in [math.radians(-80 + j * 340 / 15) for j in range(16)]]
    loop = wire(name + "_loop", lp, 0.0011, ag, smooth=True)
    parts.append(loop)
    if ribbon:
        # dark leather cord through the loop, lying in a loose open loop
        cord = C.M("tack", tint=(0.13, 0.075, 0.04))
        ly = top + 0.0055
        pts = [(-0.050, ly + 0.035, 0.0016), (-0.030, ly + 0.012, 0.0016), (-0.010, ly + 0.001, 0.0024),
               (0.0, ly, T * 0.5 + 0.0005), (0.010, ly + 0.002, 0.0024), (0.032, ly + 0.018, 0.0016),
               (0.052, ly + 0.050, 0.0016), (0.058, ly + 0.090, 0.0016), (0.040, ly + 0.122, 0.0016),
               (0.000, ly + 0.135, 0.0016), (-0.040, ly + 0.120, 0.0016), (-0.062, ly + 0.085, 0.0016),
               (-0.064, ly + 0.055, 0.0016), (-0.056, ly + 0.030, 0.0042), (-0.040, ly + 0.016, 0.0016)]
        pts = [(x + r.uniform(-0.002, 0.002), y + r.uniform(-0.002, 0.002), z) for (x, y, z) in pts]
        parts.append(wire(name + "_cord", pts, 0.0016, cord, smooth=True, res=8))
    return group(name, parts)


# --------------------------------------------------------------------------
# B3: the sealed message scroll and the charcoal scrap behind it
# --------------------------------------------------------------------------
def _sheet(name, w, d, mat, salt, curl=0.004, nx=24, ny=18, folds=()):
    """A sheet of parchment w x d, gently cockled and curled, optional fold
    creases along x (list of y positions)."""
    r = C.rng(salt)
    verts, faces = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x = -w / 2 + w * i / nx
            y = -d / 2 + d * j / ny
            z = curl * ((x / (w / 2)) ** 2) + 0.0015 * noise.noise(Vector((x * 30 + salt, y * 30, 0)))
            for fy in folds:
                z += 0.0025 * math.exp(-((y - fy) ** 2) / 0.00002)
            verts.append((x, y, z))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    ob = C.mesh_object(name, verts, faces, mat, True)
    C.add_mod(ob, "SOLIDIFY", thickness=0.0006)
    return ob


def wax_blob(name, r=0.011, mat=None, salt=0):
    """A plain pressed blob of red sealing wax, no device: a domed disc
    with a puddled, irregular edge."""
    mat = mat or C.M("wax")
    rr = C.rng(salt)
    prof = [(0, 0.0032), (r * 0.5, 0.0030), (r * 0.8, 0.0024), (r * 0.95, 0.0012), (r, 0.0), (0, 0.0)]
    ob = C.lathe(name, prof, 40, mat, True, jitter=0.12, salt=salt)
    return ob


def sealed_scroll(name="SealedScroll", salt=51, tone=(0.72, 0.62, 0.44)):
    """A folded parchment packet (folded in three, then in half), tied with
    nothing, sealed across the edge with a plain blob of red wax. About
    14 x 9 cm. Lies on z = 0."""
    W, D, T = 0.14, 0.09, 0.006
    par = C.M("parchment", tone=tone)
    bm = bmesh.new()
    _bm_box(bm, (W, D, T), (0, 0, T / 2))
    pk = C.from_bmesh(name + "_packet", bm, par)
    C.add_mod(pk, "BEVEL", width=0.0018, segments=2, limit_method="NONE")
    C.subsurf(pk, 2)
    C.apply_all(pk)
    displace(pk, 0.0012, 0.02, salt, levels=0)
    # the top fold: a slightly lifted flap edge across the packet
    flap = _sheet(name + "_flap", W * 0.98, D * 0.55, par, salt + 1, curl=0.0015, nx=16, ny=8)
    flap.location = (0, -D * 0.2, T + 0.0004)
    wax = wax_blob(name + "_wax", 0.012, salt=salt)
    wax.location = (0.0, -D * 0.47, T * 0.4)
    wax.rotation_euler = (math.radians(-35), 0, 0)
    return group(name, [pk, flap, wax])


def charcoal_scrap(name="CharcoalScrap", salt=61, tone=(0.66, 0.57, 0.40)):
    """A smaller, creased scrap of parchment covered in faint smudged
    charcoal marks: broken strokes and smears, never letters. About
    9 x 6 cm, torn along one edge."""
    W, D = 0.09, 0.06
    par = C.M("parchment", tone=tone)
    sh = _sheet(name + "_sheet", W, D, par, salt, curl=0.003, nx=20, ny=14, folds=(0.004,))
    # tear one long edge: jitter its verts
    r = C.rng(salt)
    for v in sh.data.vertices:
        if v.co.y > D / 2 - 1e-4:
            v.co.y -= r.uniform(0.0, 0.004)
    # charcoal: short broken strokes in rows, smeared, varying weight
    marks = []
    ch = C.M("charcoal")
    rows = 6
    for row in range(rows):
        y = -D / 2 + 0.010 + row * (D - 0.02) / (rows - 1)
        x = -W / 2 + 0.008 + r.uniform(0, 0.004)
        end = W / 2 - 0.006 - r.uniform(0, 0.025)
        while x < end:
            ln = r.uniform(0.003, 0.012)
            pts = []
            for k in range(5):
                u = k / 4
                pts.append((x + ln * u, y + r.uniform(-0.0012, 0.0012) + 0.0015 * math.sin(u * 3 + row), 0.0012))
            mk = strip("%s_m%d_%d" % (name, row, len(marks)), pts, r.uniform(0.0008, 0.0015), 0.0001, ch,
                       up=(0, 0, 1))
            mk.visible_shadow = False
            marks.append(mk)
            x += ln + r.uniform(0.002, 0.006)
    # one broad smudge where a thumb dragged
    return group(name, [sh] + marks)


# --------------------------------------------------------------------------
# B2: the salted-pork barrel (the batch-2 keg prop will reuse this build)
# --------------------------------------------------------------------------
def stave_vessel(name, r_mid=0.28, r_end=0.24, h=0.80, staves=22, hoops=((0.08, 0.05), (0.92, 0.05)),
                 wood=None, iron=None, open_top=True, wall=0.018, salt=0, level=None, contents=None):
    """A coopered vessel (barrel, keg, bucket, tub) of separate staves with
    iron hoops. hoops: list of (height fraction, width). level: fraction of
    the height where the contents stop (needs contents material)."""
    r = C.rng(salt)
    wood = wood or C.M("oak", age="worn", scale=2.0)
    iron = iron or C.M("iron", kind="rusted")
    parts = []
    gap = 0.0025
    nz = 10

    def rad(z):
        u = z / h
        return r_end + (r_mid - r_end) * math.sin(u * math.pi)

    for s in range(staves):
        a0 = 2 * math.pi * s / staves + gap / r_mid
        a1 = 2 * math.pi * (s + 1) / staves - gap / r_mid
        verts, faces = [], []
        for k in range(nz + 1):
            z = h * k / nz
            R = rad(z) * (1 + r.uniform(-0.004, 0.004))
            for a in (a0, a1):
                verts.append((R * math.cos(a), R * math.sin(a), z))
                verts.append(((R - wall) * math.cos(a), (R - wall) * math.sin(a), z))
        for k in range(nz):
            o, q = 4 * k, 4 * (k + 1)
            faces += [(o, o + 2, q + 2, q), (o + 1, q + 1, q + 3, o + 3), (o, q, q + 1, o + 1), (o + 2, o + 3, q + 3, q + 2)]
        faces += [(0, 1, 3, 2), (4 * nz, 4 * nz + 2, 4 * nz + 3, 4 * nz + 1)]
        st = C.mesh_object("%s_st%d" % (name, s), verts, faces, wood, False)
        # each stave its own tone
        st["tone"] = r.random()
        st.location.z += r.uniform(-0.003, 0.003)
        parts.append(st)
    for i, (f, w) in enumerate(hoops):
        z = h * f
        R = rad(z) + 0.002
        prof = [(R, z - w / 2), (R + 0.004, z - w / 2), (R + 0.004, z + w / 2), (R, z + w / 2)]
        hp = C.lathe("%s_hoop%d" % (name, i), prof, 64, iron, False)
        parts.append(hp)
    # bottom
    bot = C.lathe(name + "_bottom", [(0, 0.03), (rad(0.03) - wall * 0.5, 0.03), (rad(0.03) - wall * 0.5, 0.05), (0, 0.05)],
                  48, wood, False)
    parts.append(bot)
    if level is not None and contents is not None:
        zl = h * level
        lid = C.lathe(name + "_contents", [(0, 0.05), (rad(zl) - wall, 0.05), (rad(zl) - wall, zl), (0, zl)], 48,
                      contents, False)
        parts.append(lid)
    return parts, rad


def pork_barrel(name="PorkBarrel", salt=71, level=0.38, line=0.80):
    """An open oak barrel of salted pork, the meat sunk well below the rim:
    dark brine with pork pieces showing, a dark brine line on the staves
    well above the meat (where it used to reach), coarse salt crusted on
    the rim. 80 cm tall."""
    h = 0.80
    parts, rad = stave_vessel(name, h=h, salt=salt, hoops=((0.06, 0.045), (0.22, 0.04), (0.78, 0.04), (0.94, 0.045)),
                              level=level, contents=C.M("brine"))
    r = C.rng(salt)
    zl = h * level
    pork = C.M("salt_pork")
    # pork pieces breaking the brine surface
    for k in range(9):
        a = r.uniform(0, 2 * math.pi)
        d = r.uniform(0, rad(zl) - 0.07)
        bm = bmesh.new()
        sz = (r.uniform(0.07, 0.11), r.uniform(0.05, 0.08), r.uniform(0.04, 0.06))
        _bm_box(bm, sz, (0, 0, 0))
        pc = C.from_bmesh("%s_pork%d" % (name, k), bm, pork)
        C.add_mod(pc, "BEVEL", width=0.012, segments=3, limit_method="NONE")
        C.subsurf(pc, 1)
        C.apply_all(pc)
        displace(pc, 0.006, 0.03, salt + k, levels=0)
        pc.location = (d * math.cos(a), d * math.sin(a), zl + r.uniform(-0.01, 0.012))
        pc.rotation_euler = (r.uniform(-0.4, 0.4), r.uniform(-0.4, 0.4), r.uniform(0, 3))
        parts.append(pc)
    # the old brine line: a dark wet band inside the staves well above the level
    line_z = h * line
    band = C.lathe(name + "_brineline", [(rad(line_z) - 0.0205, line_z - 0.012), (rad(line_z) - 0.0205, line_z + 0.004)],
                   64, C.M("dark", colour=(0.06, 0.045, 0.03)), False)
    parts.append(band)
    # stain from the line down to the brine: darker wet wood inside
    stain = C.lathe(name + "_stain", [(rad(z) - 0.0198, z) for z in [zl + 0.005, (zl + line_z) / 2, line_z - 0.012]],
                    64, C.M("oak", age="dark", scale=2.0), False)
    parts.append(stain)
    # salt crust on the rim
    for k in range(40):
        a = r.uniform(0, 2 * math.pi)
        g = C.lathe("%s_salt%d" % (name, k), [(0, 0), (0.004, 0), (0.002, 0.003), (0, 0.004)], 6, C.M("coarse_salt"))
        R = rad(h) - 0.009
        g.location = (R * math.cos(a), R * math.sin(a), h + 0.001)
        g.scale = [r.uniform(0.6, 1.5)] * 3
        parts.append(g)
    return group(name, parts)


# ==========================================================================
# BATCH 2: the other 36 satchel props
# ==========================================================================
# --------------------------------------------------------------------------
# batch 2 helpers
# --------------------------------------------------------------------------
def sheet(name, w, d, nx, ny, mat, fn=None, thick=0.0, smooth=True, offset=-1.0):
    """A grid sheet w x d with UVs (u along x, v along y), each vertex moved
    by fn(x, y) -> (X, Y, Z). thick > 0 adds a solidify below the surface
    (offset -1) or above it (offset 1)."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    grid = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x = -w / 2 + w * i / nx
            y = -d / 2 + d * j / ny
            p = fn(x, y) if fn else (x, y, 0.0)
            row.append((bm.verts.new(p), i / nx, j / ny))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            f = bm.faces.new([a[0] for a in q])
            for lp, a in zip(f.loops, q):
                lp[uvl].uv = (a[1], a[2])
    ob = C.from_bmesh(name, bm, mat, smooth)
    if thick > 0:
        C.add_mod(ob, "SOLIDIFY", thickness=thick, offset=offset)
    return ob


def page_edge(tone=(0.70, 0.62, 0.46)):
    """Page edges of a closed book: fine pale lines of leaves, grimy."""
    key = ("_page_edge", tuple(tone))
    if key in C._MATS:
        return C._MATS[key]
    b = C._NB("page_edge")
    tc = b.n("ShaderNodeTexCoord")
    wv = b.n("ShaderNodeTexWave", Scale=1.0, Distortion=1.5, Detail=2.0)
    wv.bands_direction = "Z"
    mp = b.n("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (60.0, 60.0, 900.0)
    b.link(tc.outputs["Object"], mp.inputs["Vector"])
    b.link(mp.outputs[0], wv.inputs["Vector"])
    c = b.ramp(wv.outputs["Fac"], tuple(x * 0.62 for x in tone), tuple(tone), 0.2, 0.8)
    nz = b.noise(b.coords(1.0), 40.0, 4, 0.6)
    col = b.mix(b.math("MULTIPLY", nz.outputs["Fac"], 0.35), c.outputs[0], tuple(x * 0.6 for x in tone))
    b.link(col, b.bsdf.inputs["Base Color"])
    bp = b.bump(wv.outputs["Fac"], 0.25, 0.0004)
    b.link(bp.outputs[0], b.bsdf.inputs["Normal"])
    b.set(Roughness=0.85, Specular_IOR_Level=0.3)
    C._MATS[key] = b.m
    return b.m


def stained(base, colour, amount=0.7, scale=9.0, below=None, soft=0.012, salt=0, lo=0.50, hi=0.62):
    """A copy of a library material with blotchy stains mixed into its
    colour. below: stain only under this object Z, with a ragged edge (mud
    at the foot of a sack)."""
    key = ("_stained", base.name, tuple(colour), amount, scale, below, salt, lo, hi)
    if key in C._MATS:
        return C._MATS[key]
    m = base.copy()
    m.name = base.name + "_stained"
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    src = bs.inputs["Base Color"].links[0].from_socket if bs.inputs["Base Color"].links else None
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (salt * 1.7, salt * 2.9, salt * 0.6)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = 6.0
    nz.inputs["Roughness"].default_value = 0.65
    nt.links.new(mp.outputs[0], nz.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.interpolation_type = "SMOOTHSTEP"
    mr.inputs["From Min"].default_value = lo
    mr.inputs["From Max"].default_value = hi
    nt.links.new(nz.outputs["Fac"], mr.inputs["Value"])
    fac = mr.outputs[0]
    if below is not None:
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(tc.outputs["Object"], sep.inputs[0])
        ad = nt.nodes.new("ShaderNodeMath")
        ad.operation = "MULTIPLY_ADD"
        nt.links.new(nz.outputs["Fac"], ad.inputs[0])
        ad.inputs[1].default_value = soft * 4
        nt.links.new(sep.outputs["Z"], ad.inputs[2])
        lt = nt.nodes.new("ShaderNodeMapRange")
        lt.interpolation_type = "SMOOTHSTEP"
        lt.inputs["From Min"].default_value = below + soft * 2 + soft
        lt.inputs["From Max"].default_value = below + soft * 2 - soft
        nt.links.new(ad.outputs[0], lt.inputs["Value"])
        fac = lt.outputs[0]
    k = nt.nodes.new("ShaderNodeMath")
    k.operation = "MULTIPLY"
    k.inputs[1].default_value = amount
    nt.links.new(fac, k.inputs[0])
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    nt.links.new(k.outputs[0], mx.inputs["Factor"])
    if src is not None:
        nt.links.new(src, mx.inputs[6])
    else:
        mx.inputs[6].default_value = bs.inputs["Base Color"].default_value
    mx.inputs[7].default_value = (*colour, 1)
    nt.links.new(mx.outputs[2], bs.inputs["Base Color"])
    C._MATS[key] = m
    return m


def pebble(name, size=0.03, mat=None, salt=0):
    """A smooth river stone (map weights)."""
    r = C.rng(salt)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.5)
    sx, sz = r.uniform(1.1, 1.4), r.uniform(0.45, 0.6)
    for v in bm.verts:
        v.co = Vector((v.co.x * size * sx, v.co.y * size, v.co.z * size * sz))
    ob = C.from_bmesh(name, bm, mat or C.M("limestone", scale=2.0, grime=0.3), True)
    displace(ob, size * 0.05, size * 1.5, salt, levels=1)
    low = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z -= low
    return ob


def split_seal(name, r=0.011, mat=None, salt=0, gap=0.0025, turn=0.25):
    """A wax seal broken in two along a ragged line: two pieces, the second
    nudged apart and turned a little. Returns (pieceA, pieceB)."""
    blob = wax_blob(name + "_tmp", r, mat, salt)
    out = []
    for k, clear in enumerate(("outer", "inner")):
        bm = bmesh.new()
        bm.from_mesh(blob.data)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0.0, 0.0, 0.0), plane_no=(1.0, 0.35, 0.0),
                                     clear_outer=(clear == "outer"), clear_inner=(clear == "inner"))
        edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.holes_fill(bm, edges=edges)
        ob = C.from_bmesh("%s_%d" % (name, k), bm, blob.data.materials[0], True)
        if k == 1:
            ob.location = (gap, gap * 0.35, 0.0)
            ob.rotation_euler = (0.0, 0.0, turn)
        out.append(ob)
    bpy.data.objects.remove(blob)
    return out


def tied_knot(name, at, mat, r=0.0016, salt=0, ends=((0.04, 0.03), (0.05, -0.02)), z_end=0.0):
    """A small knot at `at` with two loose ends running off to points
    (dx, dy) on the ground (z = z_end)."""
    rr = C.rng(salt)
    a = Vector(at)
    parts = []
    for k in range(2):
        ph = k * math.pi / 2
        pts = [a + Vector((0.004 * math.cos(t + ph), 0.004 * math.sin(t + ph) * 0.6, 0.002 * math.sin(2 * t)))
               for t in [j / 9 * 2 * math.pi for j in range(9)]]
        parts.append(wire("%s_k%d" % (name, k), pts, r * 1.1, mat, cyclic=True))
    for k, (dx, dy) in enumerate(ends):
        e = a + Vector((dx, dy, 0))
        e.z = z_end + r
        mid = a.lerp(e, 0.5) + Vector((rr.uniform(-0.006, 0.006), rr.uniform(-0.006, 0.006), 0.0))
        mid.z = max(z_end + r, a.z * 0.45)
        parts.append(wire("%s_e%d" % (name, k), [a, mid, e], r, mat))
    return parts


# --------------------------------------------------------------------------
# rolled scrolls
# --------------------------------------------------------------------------
def scroll_roll(name, L=0.30, r_core=0.004, turns=5.0, gap=0.0012, mat=None, thick=0.0007, salt=0,
                tail=0.0, telescope=0.0):
    """A rolled sheet: a spiral section in the YZ plane carried along X,
    lying on the ground with its outer edge at the bottom and an optional
    loose tail running out flat toward -Y. telescope staggers the turns
    along X so the end shows the spiral stepping out. Returns (object,
    outer radius)."""
    rr = C.rng(salt)
    nth = int(turns * 40)
    nx = 28
    r_out = r_core + gap * turns
    sec = []
    for i in range(nth + 1):
        f = i / nth
        th = -math.pi / 2 - turns * 2 * math.pi * (1 - f)
        rad = r_core + gap * turns * f
        sec.append((-rad * math.cos(th), rad * math.sin(th) + r_out, f))
    if tail > 0:
        n_t = 8
        for k in range(1, n_t + 1):
            s = tail * k / n_t
            sec.append((-s, 0.0006 + 0.0015 * (1 - k / n_t) ** 2, 1.0))
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    grid = []
    for j, (y, z, f) in enumerate(sec):
        row = []
        for i in range(nx + 1):
            u = i / nx
            x = -L / 2 + L * u + telescope * (f - 0.5)
            if i in (0, nx):
                x += rr.uniform(-0.0008, 0.0008)
            row.append((bm.verts.new((x, y, z)), u, j / max(1, len(sec) - 1)))
        grid.append(row)
    for j in range(len(sec) - 1):
        for i in range(nx):
            q = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            fc = bm.faces.new([a[0] for a in q])
            for lp, a in zip(fc.loops, q):
                lp[uvl].uv = (a[1], a[2])
    ob = C.from_bmesh(name, bm, mat, True)
    C.add_mod(ob, "SOLIDIFY", thickness=thick, offset=0.0)
    C.apply_all(ob)
    displace(ob, 0.0004, 0.03, salt, levels=0)
    return ob, r_out


def _roll_tie(name, x, r_out, mat, width=0.0, rad=0.0018, salt=0, ends=((0.05, -0.05), (0.08, -0.02))):
    """A cord (width = 0) or flat ribbon (width > 0) round a roll at x, with
    a knot or bow on top and the ends trailing to the ground in front."""
    parts = []
    R = r_out + (rad if width == 0 else 0.0006)
    ring = [(x + 0.0008 * math.sin(3 * a), R * math.cos(a), r_out + R * math.sin(a))
            for a in [j / 32 * 2 * math.pi for j in range(32)]]
    top = Vector((x, -R * 0.35, r_out + R * 0.94))
    if width == 0:
        parts.append(wire(name + "_ring", ring, rad, mat, cyclic=True))
        parts += tied_knot(name, top, mat, rad, salt, ends)
    else:
        ring.append(ring[0])
        parts.append(strip(name + "_ring", ring, width, 0.0006, mat, up=lambda i, t: (1, 0, 0), smooth=False))
        rr = C.rng(salt)
        for k, sgn in enumerate((-1, 1)):
            lp = [top, top + Vector((sgn * 0.016, -0.004, 0.006)), top + Vector((sgn * 0.026, -0.010, 0.002)),
                  top + Vector((sgn * 0.016, -0.012, -0.002)), top]
            parts.append(strip("%s_bow%d" % (name, k), catmull(lp, 6), width * 0.9, 0.0006, mat,
                               up=lambda i, t: (0, 0.4, 1), smooth=False))
        for k, (dx, dy) in enumerate(ends):
            e = top + Vector((dx, dy, 0))
            e.z = 0.0008
            mid = top.lerp(e, 0.45)
            mid.z = r_out * 0.9
            mid.x += rr.uniform(-0.01, 0.01)
            parts.append(strip("%s_tail%d" % (name, k), catmull([top, mid, e], 6), width * 0.9, 0.0006, mat,
                               up=lambda i, t: (0, 0, 1), smooth=False))
    return parts, top


def rolled_scroll(name, L=0.30, turns=5.0, tone=(0.66, 0.56, 0.38), tie="cord", tie_col=(0.10, 0.25, 0.08),
                  seal_col=(0.50, 0.035, 0.03), seal_r=0.013, gap=0.0012, salt=0, tail=0.03, telescope=0.004,
                  r_core=0.004, ends=((0.05, -0.05), (0.08, -0.02))):
    """A rolled parchment tied at its middle (cord or ribbon) with a wax
    seal pressed over the knot. Lies along X on z = 0."""
    par = C.M("parchment", tone=tone)
    roll, r_out = scroll_roll(name + "_roll", L, r_core, turns, gap, par, salt=salt, tail=tail, telescope=telescope)
    tm = C.M("ribbon", colour=tie_col) if tie == "ribbon" else C.M("rope", colour=tie_col)
    parts, top = _roll_tie(name + "_tie", 0.0, r_out, tm, width=(0.009 if tie == "ribbon" else 0.0),
                           rad=0.0016, salt=salt, ends=ends)
    seal = wax_blob(name + "_seal", seal_r, C.M("wax", colour=seal_col), salt)
    seal.location = top + Vector((0.0, -0.002, -0.0004))
    seal.rotation_euler = (math.radians(-25), 0.0, 0.0)
    # a plain ring pressed into the wax (a seal with no device)
    ringm = wire(name + "_sealring", [(seal_r * 0.55 * math.cos(a), seal_r * 0.55 * math.sin(a), 0.0030)
                                      for a in [j / 24 * 2 * math.pi for j in range(24)]],
                 0.0006, C.M("wax", colour=tuple(c * 0.7 for c in seal_col)), cyclic=True)
    ringm.parent = seal
    return group(name, [roll, seal] + parts)


# --------------------------------------------------------------------------
# P-sealed-message-scroll: the B3 packet, tied, the charcoal note behind it
# --------------------------------------------------------------------------
def sealed_message_scroll(name="SealedMsg", salt=51):
    """The steward's message from B3: the same folded packet and plain red
    seal, now with a turn of twine round it, the smaller charcoal scrap
    still stuck to its back and showing past one corner."""
    pk = sealed_scroll(name + "_packet", salt)
    sc = charcoal_scrap(name + "_scrap", 61)
    sc.location = (0.038, 0.034, -0.0004)
    sc.rotation_euler = (0, 0, math.radians(-14))
    tw = C.M("rope", colour=(0.42, 0.33, 0.20))
    D, T = 0.09, 0.006
    pts = []
    for j in range(28):
        a = j / 28 * 2 * math.pi
        y = (D / 2 + 0.0012) * max(-1, min(1, 1.25 * math.cos(a)))
        z = T / 2 + (T / 2 + 0.0014) * max(-1, min(1, 1.6 * math.sin(a)))
        pts.append((-0.035 + 0.0006 * math.sin(3 * a), y, max(0.0004, z)))
    parts = [pk, sc, wire(name + "_twine", pts, 0.0011, tw, cyclic=True)]
    parts += tied_knot(name + "_knot", (-0.035, 0.012, T + 0.0020), tw, 0.0011, salt,
                       ends=((-0.045, -0.060), (-0.015, -0.075)), z_end=0.0)
    return group(name, parts)


# --------------------------------------------------------------------------
# P-neighboring-castle-letter (and the spy letters)
# --------------------------------------------------------------------------
def folded_letter(name="Letter", W=0.15, D=0.10, tone=(0.42, 0.34, 0.21), seal_col=(0.03, 0.06, 0.24),
                  broken=True, salt=81, seal_r=0.012, flap_lift=0.002, smudge=False):
    """Heavy parchment folded into a packet: the body, a top flap folded
    down over it with a lifted edge and creases, the seal across the flap
    edge, broken in two when the letter has been read."""
    par = C.M("parchment", tone=tone)
    T = 0.0045

    def body_fn(x, y):
        z = T * (1 - (abs(x) / (W / 2)) ** 8) * (1 - (abs(y) / (D / 2)) ** 8)
        z += 0.0006 * noise.noise(Vector((x * 25 + salt, y * 25, 0)))
        return (x, y, max(0.0, z))
    body = sheet(name + "_body", W, D, 30, 20, par, body_fn, thick=0.0008, offset=1.0)
    C.apply_all(body)
    fy0 = -D * 0.12                       # the flap's free edge, where the seal sits

    def flap_fn(x, y):
        yy = fy0 + (y + D / 2) / D * (D / 2 - fy0)
        z = T + 0.0010 + 0.0008 * noise.noise(Vector((x * 30, yy * 30 + salt, 1)))
        k = 1 - (yy - fy0) / (D / 2 - fy0)
        z += flap_lift * k ** 3 * (0.6 + 0.4 * (x / W + 0.5))
        z += 0.0012 * math.exp(-((x + W * 0.17) ** 2) / 0.00002) + 0.0010 * math.exp(-((x - W * 0.2) ** 2) / 0.00002)
        return (x * 0.985, yy, z)
    flap = sheet(name + "_flap", W, D, 30, 16, par, flap_fn, thick=0.0007, offset=1.0)
    C.apply_all(flap)
    parts = [body, flap]
    if smudge:
        sm = sheet(name + "_smudge", 0.03, 0.018, 4, 3, C.M("soft_ink", colour=(0.10, 0.08, 0.06), opacity=0.18),
                   lambda x, y: (x + W * 0.25, y + D * 0.18, T + 0.0028 + 0.0012))
        parts.append(sm)
    wm = C.M("wax", colour=seal_col)
    sz = T + 0.001
    if broken:
        a, b = split_seal(name + "_seal", seal_r, wm, salt, gap=0.0035, turn=0.3)
        for p in (a, b):
            p.location += Vector((0.0, fy0 - seal_r * 0.15, T + 0.0018 + flap_lift))
            parts.append(p)
    else:
        s = wax_blob(name + "_seal", seal_r, wm, salt)
        s.location = (0.0, fy0 - seal_r * 0.15, T + 0.0018 + flap_lift)
        parts.append(s)
    return group(name, parts)


def captured_spy_letters(name="SpyLetters", salt=91):
    """Four small folded letters of different sizes and tones, stacked a
    little askew, tied both ways with string and knotted on top; the seals
    broken (red, dark red, black-green)."""
    specs = [((0.135, 0.090), (0.42, 0.35, 0.22), (0.45, 0.04, 0.03), 0.00, 3),
             ((0.125, 0.085), (0.48, 0.40, 0.27), (0.06, 0.07, 0.05), 0.12, -5),
             ((0.130, 0.080), (0.38, 0.31, 0.19), (0.32, 0.03, 0.03), -0.08, 7),
             ((0.118, 0.078), (0.45, 0.37, 0.24), (0.50, 0.035, 0.03), 0.05, -2)]
    parts = []
    z = 0.0
    for k, ((w, d), tone, sc, rot, dx) in enumerate(specs):
        lt = folded_letter("%s_l%d" % (name, k), w, d, tone, sc, broken=True, salt=salt + k * 7,
                           seal_r=0.0095, flap_lift=0.003)
        lt.location = (dx * 0.001, (k - 1.5) * 0.002, z)
        lt.rotation_euler = (0, 0, rot)
        parts.append(lt)
        z += 0.0068
    st = C.M("rope", colour=(0.50, 0.42, 0.28))
    H = z + 0.001
    for k, (ax, half) in enumerate(((0, 0.050), (1, 0.074))):
        pts = []
        for j in range(28):
            a = j / 28 * 2 * math.pi
            s = (half + 0.001) * max(-1, min(1, 1.3 * math.cos(a)))
            zz = H / 2 + (H / 2 + 0.0008) * max(-1, min(1, 1.5 * math.sin(a)))
            pts.append((s, 0.004, max(0.0006, zz)) if ax == 0 else (0.006, s, max(0.0006, zz)))
        parts.append(wire("%s_str%d" % (name, k), pts, 0.0010, st, cyclic=True))
    parts += tied_knot(name + "_knot", (0.006, 0.004, H + 0.0016), st, 0.0010, salt,
                       ends=((0.07, -0.06), (0.09, -0.02)), z_end=0.0)
    return group(name, parts)


# --------------------------------------------------------------------------
# P-captains-map
# --------------------------------------------------------------------------
def captains_map(name="CaptainsMap", salt=101):
    """A large aged parchment unrolled on the ground, the four corners held
    by smooth stones, the edges between them lifting a little. Faint brown
    ink: a river winding across, ranges of hills as rows of small humps, a
    castle as a little square with corner towers, clumps of trees as tiny
    rings, a dotted track. No lettering."""
    W, D = 0.46, 0.34
    r = C.rng(salt)
    par = C.M("parchment", tone=(0.44, 0.33, 0.19))

    def h(x, y):
        z = 0.0009 * (noise.noise(Vector((x * 8 + salt, y * 8, 0))) + 0.6)
        ex = (abs(x) / (W / 2)) ** 6
        ey = (abs(y) / (D / 2)) ** 6
        corner = math.exp(-(((abs(x) - W / 2) ** 2 + (abs(y) - D / 2) ** 2) / 0.003))
        z += (0.010 * ex + 0.006 * ey) * (1 - corner)
        return max(0.0004, z)
    mp = sheet(name + "_sheet", W, D, 60, 44, par, lambda x, y: (x, y, h(x, y)), thick=0.0007)
    parts = [mp]
    ink = C.M("soft_ink", colour=(0.20, 0.13, 0.08), opacity=0.55)

    def line(nm, pts, wdt):
        P = catmull([(x, y, 0.0) for (x, y) in pts], 6)
        for p in P:
            p.z = h(p.x, p.y) + 0.0003
        parts.append(strip(nm, P, wdt, 0.0001, ink, up=(0, 0, 1), smooth=False))
    rv = [(-0.21, 0.10), (-0.15, 0.07), (-0.10, 0.09), (-0.04, 0.03), (0.0, -0.02), (0.05, -0.03),
          (0.10, 0.01), (0.15, -0.04), (0.21, -0.08)]
    line(name + "_river", rv, 0.0030)
    line(name + "_river2", [(x, y - 0.006) for (x, y) in rv], 0.0012)
    for g, (cx, cy, n) in enumerate(((-0.14, -0.10, 5), (0.12, 0.10, 4), (0.15, -0.12, 3))):
        for k in range(n):
            x = cx + k * 0.022 + r.uniform(-0.003, 0.003)
            y = cy + (k % 2) * 0.012
            line("%s_hill%d_%d" % (name, g, k), [(x - 0.011, y), (x - 0.006, y + 0.008), (x, y + 0.012),
                                                 (x + 0.006, y + 0.008), (x + 0.011, y)], 0.0016)
    cx, cy, s = -0.02, 0.07, 0.022
    line(name + "_cst", [(cx - s, cy - s), (cx + s, cy - s), (cx + s, cy + s), (cx - s, cy + s), (cx - s, cy - s)],
         0.0020)
    for k, (dx, dy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        tx, ty, t = cx + dx * s, cy + dy * s, 0.006
        line("%s_tw%d" % (name, k), [(tx - t, ty - t), (tx + t, ty - t), (tx + t, ty + t), (tx - t, ty + t),
                                     (tx - t, ty - t)], 0.0016)
    for k in range(16):
        g = min(2, k // 6)
        bx, by = ((0.06, 0.12), (-0.17, 0.03), (0.08, -0.10))[g]
        x, y = bx + r.uniform(-0.03, 0.03), by + r.uniform(-0.018, 0.018)
        rr = 0.0045
        ring = [(x + rr * math.cos(a), y + rr * math.sin(a)) for a in [j / 10 * 2 * math.pi for j in range(11)]]
        line("%s_tree%d" % (name, k), ring, 0.0011)
    tr = catmull([Vector((cx, cy - s, 0)), Vector((-0.05, 0.0, 0)), Vector((-0.09, -0.06, 0)),
                  Vector((-0.06, -0.14, 0))], 10)
    for k in range(0, len(tr) - 1, 2):
        a, b = tr[k], tr[k + 1]
        line("%s_trk%d" % (name, k), [(a.x, a.y), (a.x * 0.5 + b.x * 0.5, a.y * 0.5 + b.y * 0.5)], 0.0014)
    for k, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        pb = pebble("%s_stone%d" % (name, k), r.uniform(0.042, 0.055),
                    C.M("limestone", scale=3.0, grime=0.8, tint=(0.52, 0.48, 0.42)), salt + k)
        px, py = sx * (W / 2 - 0.022), sy * (D / 2 - 0.020)
        pb.location = (px, py, h(px, py) - 0.001)
        pb.rotation_euler = (0, 0, r.uniform(0, 3))
        parts.append(pb)
    return group(name, parts)


# --------------------------------------------------------------------------
# books
# --------------------------------------------------------------------------
def book(name, W=0.11, H=0.15, T=0.035, cover=None, tone=(0.70, 0.62, 0.46), board=0.0035, bands=0,
         corners=None, fore_open=0.0, salt=0, wear=1.0):
    """A closed book lying on its back cover: cover in the XY plane, spine
    along Y at -X. Boards a little larger than the page block, a rounded
    leather spine, optional raised bands, optional metal corner pieces on
    the fore corners, fore_open (radians) lifts the top board at the fore
    edge so the pages show as a pale line."""
    cover = cover or C.M("tack", tint=(0.30, 0.17, 0.08))
    parts = []
    sq = 0.003
    bot = C.box_mesh(name + "_bot", (W, H, board), (0, 0, board / 2), cover)
    C.add_mod(bot, "BEVEL", width=board * 0.45, segments=3, limit_method="NONE")
    C.subsurf(bot, 1)
    C.apply_all(bot)
    displace(bot, 0.0006 * wear, 0.03, salt, levels=0)
    pb_h = T - 2 * board
    pages = C.box_mesh(name + "_pages", (W - sq - 0.004, H - 2 * sq, pb_h),
                       (sq / 2 + 0.0015, 0, board + pb_h / 2), page_edge(tone))
    C.add_mod(pages, "BEVEL", width=0.0015, segments=2, limit_method="NONE")
    C.apply_all(pages)
    for v in pages.data.vertices:
        if v.co.x > 0:
            v.co.x -= 0.0025 * (1 - ((v.co.z - board - pb_h / 2) / (pb_h / 2)) ** 2)
    top = C.box_mesh(name + "_top", (W, H, board), (W / 2, 0, -board / 2), cover)
    C.add_mod(top, "BEVEL", width=board * 0.45, segments=3, limit_method="NONE")
    C.subsurf(top, 1)
    C.apply_all(top)
    displace(top, 0.0006 * wear, 0.03, salt + 1, levels=0)
    top.location = (-W / 2, 0, T)
    top.rotation_euler = (0, -fore_open, 0)
    parts += [bot, pages, top]
    prof = []
    for k in range(13):
        a = -math.pi / 2 + math.pi * k / 12
        prof.append((-W / 2 - 0.0015 - (T / 2) * 0.35 * math.cos(a), T / 2 + (T / 2) * math.sin(a)))
    bm = bmesh.new()
    rows = []
    for j in range(9):
        y = -H / 2 + H * j / 8
        rows.append([bm.verts.new((x, y, z)) for (x, z) in prof])
    for j in range(8):
        for k in range(12):
            bm.faces.new((rows[j][k], rows[j][k + 1], rows[j + 1][k + 1], rows[j + 1][k]))
    sp = C.from_bmesh(name + "_spine", bm, cover, True)
    C.add_mod(sp, "SOLIDIFY", thickness=board * 0.6, offset=-1.0)
    C.subsurf(sp, 1)
    C.apply_all(sp)
    parts.append(sp)
    for k in range(bands):
        y = -H / 2 + H * (k + 1) / (bands + 1)
        parts.append(wire("%s_band%d" % (name, k), [(x - 0.0012, y, z) for (x, z) in prof], 0.0022, cover))
    if corners is not None:
        cs = 0.024
        for sy in (-1, 1):
            for flip in (1, -1):
                if flip > 0 and fore_open:
                    continue
                bm = bmesh.new()
                p = [(W / 2 + 0.0008, sy * (H / 2 + 0.0008)), (W / 2 - cs, sy * (H / 2 + 0.0008)),
                     (W / 2 + 0.0008, sy * (H / 2 - cs))]
                vs = [bm.verts.new((x, y, 0.0)) for (x, y) in p]
                f = bm.faces.new(vs)
                ext = bmesh.ops.extrude_face_region(bm, geom=[f])
                for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
                    v.co.z = 0.0011
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
                cp = C.from_bmesh("%s_corner%d%d" % (name, sy, flip), bm, corners)
                C.add_mod(cp, "BEVEL", width=0.0004, segments=2, limit_method="NONE")
                C.apply_all(cp)
                cp.location.z = T if flip > 0 else -0.0011
                parts.append(cp)
                ed = C.box_mesh("%s_cedge%d%d" % (name, sy, flip), (0.0012, cs * 0.7, board + 0.0022),
                                (W / 2 + 0.0008, sy * (H / 2 - cs * 0.35),
                                 (T - board / 2) if flip > 0 else board / 2), corners)
                parts.append(ed)
    return group(name, parts)


def coded_journal(name="CodedJournal", salt=111):
    """Thomas's code journal: small and thick, soft dark brown leather
    boards worn at the corners, a long leather tie wound round it once and
    its end lying loose, ink stains on the cover, grubby page edges."""
    W, H, T = 0.10, 0.14, 0.040
    cov = C.M("tack", tint=(0.24, 0.13, 0.06))
    bk = book(name + "_book", W, H, T, cov, (0.62, 0.54, 0.38), board=0.003, salt=salt, wear=1.6)
    parts = [bk]
    thong = C.M("tack", tint=(0.20, 0.10, 0.05))
    pts = []
    for j in range(30):
        a = j / 30 * 2 * math.pi
        x = (W / 2 + 0.0045) * max(-1, min(1, 1.25 * math.cos(a))) + 0.0005
        z = T / 2 + (T / 2 + 0.0018) * max(-1, min(1, 1.35 * math.sin(a)))
        pts.append((x, 0.012, max(0.0012, z)))
    parts.append(wire(name + "_tie", pts, 0.0016, thong, cyclic=True))
    tail = [(W / 2 + 0.004, 0.012, T * 0.55), (W / 2 + 0.012, 0.004, T * 0.25), (W / 2 + 0.03, -0.02, 0.0016),
            (W / 2 + 0.05, -0.06, 0.0016), (W / 2 + 0.035, -0.10, 0.0016), (W / 2 + 0.055, -0.13, 0.0016)]
    parts.append(wire(name + "_tail", tail, 0.0016, thong))
    r = C.rng(salt)
    ink = C.M("soft_ink", colour=(0.03, 0.025, 0.03), opacity=0.55)
    for k in range(3):
        rr = r.uniform(0.004, 0.009)
        x, y = W * 0.25 + r.uniform(-0.015, 0.015), r.uniform(-0.05, 0.05)
        pr = [(rr * math.cos(a) * (1 + 0.25 * math.sin(3 * a + k)), rr * math.sin(a) * (1 + 0.2 * math.cos(2 * a)))
              for a in [j / 14 * 2 * math.pi for j in range(14)]]
        bm = bmesh.new()
        vs = [bm.verts.new((x + px, y + py, T + 0.0005)) for (px, py) in pr]
        bm.faces.new(vs)
        parts.append(C.from_bmesh("%s_ink%d" % (name, k), bm, ink))
    return group(name, parts)


def strategy_book(name="StrategyBook", salt=121):
    """A big library book of maps and plans: thick, leather over boards,
    four raised bands on a worn spine, brass corner pieces, a loose strip of
    faded red cloth as a bookmark hanging out of the head."""
    W, H, T = 0.20, 0.27, 0.075
    cov = C.M("tack", tint=(0.32, 0.17, 0.09))
    bk = book(name + "_book", W, H, T, cov, (0.68, 0.60, 0.44), board=0.005, bands=4, corners=C.M("brass"),
              salt=salt, wear=1.3)
    parts = [bk]
    cl = C.M("linen", colour=(0.36, 0.08, 0.06), scale=40.0)
    pts = [(0.03, -H / 2 + 0.02, T * 0.6), (0.032, -H / 2 - 0.004, T * 0.62), (0.036, -H / 2 - 0.02, T * 0.45),
           (0.04, -H / 2 - 0.032, T * 0.12), (0.046, -H / 2 - 0.045, 0.0006), (0.06, -H / 2 - 0.075, 0.0006)]
    parts.append(strip(name + "_mark", catmull(pts, 6), 0.012, 0.0005, cl, up=(0, 0, 1)))
    return group(name, parts)


# --------------------------------------------------------------------------
# P-wax-schedule-tablet
# --------------------------------------------------------------------------
def wax_schedule_tablet(name="WaxTablet", salt=131):
    """A wooden writing tablet: a frame of worn oak round a recess of dark
    wax, scratched with plain ruled lines and a grid of boxes, some ticked;
    a wooden stylus with a bone point and a flat smoothing end beside it."""
    W, D, T = 0.17, 0.12, 0.012
    oak = C.M("oak", age="worn", scale=3.0)
    parts = []
    base = C.box_mesh(name + "_base", (W, D, T * 0.45), (0, 0, T * 0.225), oak)
    fr = 0.014
    for k, (sx, sy, cx, cy) in enumerate(((W, fr, 0, -D / 2 + fr / 2), (W, fr, 0, D / 2 - fr / 2),
                                          (fr, D - 2 * fr, -W / 2 + fr / 2, 0), (fr, D - 2 * fr, W / 2 - fr / 2, 0))):
        parts.append(C.box_mesh("%s_fr%d" % (name, k), (sx, sy, T), (cx, cy, T / 2), oak))
    for k, p in enumerate([base] + parts):
        C.add_mod(p, "BEVEL", width=0.0012, segments=2, limit_method="NONE")
        C.subsurf(p, 1)
        C.apply_all(p)
        displace(p, 0.0003, 0.02, salt + k, levels=0)
    parts.append(base)
    wz = T * 0.82
    wax = C.box_mesh(name + "_wax", (W - 2 * fr + 0.001, D - 2 * fr + 0.001, wz - T * 0.45),
                     (0, 0, (wz + T * 0.45) / 2), C.M("wax", colour=(0.035, 0.03, 0.02)))
    parts.append(wax)
    sm = C.M("beeswax", colour=(0.42, 0.34, 0.18))
    r = C.rng(salt)
    x0, x1 = -W / 2 + fr + 0.006, W / 2 - fr - 0.006
    y0, y1 = -D / 2 + fr + 0.006, D / 2 - fr - 0.006

    def scr(nm, pts, w=0.0007):
        P = [(x + r.uniform(-0.0002, 0.0002), y + r.uniform(-0.0002, 0.0002), wz + 0.00008) for (x, y) in pts]
        parts.append(strip(nm, P, w, 0.0001, sm, up=(0, 0, 1), smooth=False))
    cols, rows = 5, 4
    for i in range(cols + 1):
        x = x0 + (x1 - x0) * i / cols
        scr("%s_v%d" % (name, i), [(x, y0), (x, y1)])
    for j in range(rows + 1):
        y = y0 + (y1 - y0) * j / rows
        scr("%s_h%d" % (name, j), [(x0, y), (x1, y)])
    for i in range(cols):
        for j in range(rows):
            u = r.random()
            cx = x0 + (x1 - x0) * (i + 0.5) / cols
            cy = y0 + (y1 - y0) * (j + 0.5) / rows
            dx, dy = (x1 - x0) / cols * 0.3, (y1 - y0) / rows * 0.3
            if u < 0.45:
                scr("%s_t%d%d" % (name, i, j), [(cx - dx, cy), (cx - dx * 0.2, cy - dy), (cx + dx, cy + dy)], 0.0006)
            elif u < 0.7:
                scr("%s_s%d%d" % (name, i, j), [(cx - dx, cy), (cx + dx, cy)], 0.0006)
    prof = [(0.0, 0.0), (0.0012, 0.004), (0.0022, 0.016), (0.0030, 0.03), (0.0032, 0.09), (0.0034, 0.115),
            (0.0060, 0.123), (0.0062, 0.130), (0.0, 0.131)]
    sty = C.lathe(name + "_stylus", prof, 16, C.M("oak", age="new", scale=6.0), True)
    for v in sty.data.vertices:
        if v.co.z > 0.118:
            v.co.y *= 0.35
    tip = C.lathe(name + "_tip", [(0.0, 0.0), (0.0012, 0.004), (0.0019, 0.012), (0.0, 0.0125)], 12, C.M("bone"), True)
    tip.parent = sty
    tip.location = (0, 0, -0.0002)
    sty.rotation_euler = (0, math.radians(90), math.radians(8))
    sty.location = (-0.065, -D / 2 - 0.016, 0.0034)
    parts.append(sty)
    return group(name, parts)


# --------------------------------------------------------------------------
# soft bags and bundles
# --------------------------------------------------------------------------
def gathered_bag(name, prof, mat, salt=0, folds=9, fold_amp=0.10, neck=0.75, lobes=0, lobe_amp=0.0,
                 lobe_h=0.0, lean=(0.0, 0.0), slump=0.0, nth=64, rows=40, disp=(0.008, 0.06)):
    """A soft bag built round Z from a (radius, z) profile: pleats gathered
    toward the neck (at fraction `neck` of the profile), an optional
    lobed head above the neck (cloth corners or a ruffle), the top leaning
    over (lean: x, y offset at the top) and settling (slump squashes the
    upper half). Rests on z = 0."""
    r = C.rng(salt)
    ph = [r.uniform(0, 6.28) for _ in range(6)]
    # resample the profile evenly
    P = catmull([Vector((a, 0, b)) for (a, b) in prof], 8)
    L = [0.0]
    for i in range(1, len(P)):
        L.append(L[-1] + (P[i] - P[i - 1]).length)
    total = L[-1]
    samp = []
    j = 0
    for k in range(rows + 1):
        d = total * k / rows
        while j < len(L) - 2 and L[j + 1] < d:
            j += 1
        f = (d - L[j]) / max(1e-9, L[j + 1] - L[j])
        samp.append(P[j].lerp(P[j + 1], min(1, max(0, f))))
    H = max(p.z for p in samp)
    bm = bmesh.new()
    grid = []
    for k, p in enumerate(samp):
        u = k / rows
        row = []
        for i in range(nth):
            th = 2 * math.pi * i / nth
            rad = p.x
            g = math.exp(-((u - neck) / 0.12) ** 2)
            rad *= 1 + fold_amp * g * math.sin(folds * th + ph[0] + 2 * math.sin(th + ph[1]))
            rad *= 1 + 0.04 * math.sin(3 * th + ph[2]) * (1 - g)
            z = p.z
            if lobes and u > neck:
                h = (u - neck) / (1 - neck)
                lo = math.cos(lobes * th + ph[3])
                rad *= 1 + lobe_amp * h * lo
                z += lobe_h * h * (lo + 0.3 * math.sin(2 * lobes * th + ph[4]))
            x, y = rad * math.cos(th), rad * math.sin(th)
            zz = z / H if H else 0
            x += lean[0] * zz ** 2
            y += lean[1] * zz ** 2
            if slump:
                z -= slump * H * max(0.0, zz - 0.35) ** 2
            row.append(bm.verts.new((x, y, max(0.0, z))))
        grid.append(row)
    for k in range(rows):
        for i in range(nth):
            a, b = grid[k][i], grid[k][(i + 1) % nth]
            c, d = grid[k + 1][(i + 1) % nth], grid[k + 1][i]
            bm.faces.new((a, b, c, d))
    bm.faces.new(grid[0][::-1])
    ob = C.from_bmesh(name, bm, mat, True)
    C.add_mod(ob, "SOLIDIFY", thickness=0.002, offset=-1.0)
    C.subsurf(ob, 1)
    C.apply_all(ob)
    displace(ob, disp[0], disp[1], salt, levels=0)
    displace(ob, disp[0] * 0.35, disp[1] * 0.3, salt + 1, levels=0)
    for v in ob.data.vertices:
        v.co.z = max(v.co.z, 0.0)
    return ob


def neck_cord(name, z, rad, mat, cr=0.0028, salt=0, ends=((0.05, -0.09), (0.09, -0.06)), turns=2):
    """A cord wound round a gathered neck and knotted, the ends hanging
    down to the ground."""
    parts = []
    for t in range(turns):
        zz = z + (t - (turns - 1) / 2) * cr * 1.9
        ring = [((rad + cr) * math.cos(a), (rad + cr) * math.sin(a), zz + 0.0015 * math.sin(2 * a + t))
                for a in [j / 24 * 2 * math.pi for j in range(24)]]
        parts.append(wire("%s_ring%d" % (name, t), ring, cr, mat, cyclic=True))
    at = Vector(((rad + cr) * math.cos(-1.3), (rad + cr) * math.sin(-1.3), z))
    rr = C.rng(salt)
    for k in range(2):
        ph = k * math.pi / 2
        pts = [at + Vector((0.006 * math.cos(t + ph), 0.005 * math.sin(t + ph), 0.004 * math.sin(2 * t)))
               for t in [j / 9 * 2 * math.pi for j in range(9)]]
        parts.append(wire("%s_k%d" % (name, k), pts, cr * 1.05, mat, cyclic=True))
    out = Vector((at.x, at.y, 0)).normalized()
    side = Vector((-out.y, out.x, 0))
    for k, (dx, dy) in enumerate(ends):
        ln = 0.035 + 0.025 * k + rr.uniform(0, 0.01)
        sd = side * (0.006 if k else -0.006)
        p1 = at + out * 0.008 + sd + Vector((0, 0, -0.008))
        p2 = at + out * (0.016 + 0.004 * k) + sd * 1.6 + Vector((0, 0, -ln * 0.55))
        p3 = at + out * (0.020 + 0.006 * k) + sd * 2.0 + Vector((0, 0, -ln))
        parts.append(wire("%s_e%d" % (name, k), [at, p1, p2, p3], cr, mat))
        # a frayed tip
        parts.append(wire("%s_t%d" % (name, k), [p3, p3 + Vector((0.002, 0.001, -0.006))], cr * 0.6, mat))
    return parts


def salted_meat_bundle(name="MeatBundle", salt=171):
    """A lump of salted pork wrapped in a stained linen cloth, the corners
    gathered at the top, twisted and tied with a bit of string, the four
    cloth corners standing up like ears."""
    lin = stained(C.M("linen", colour=(0.40, 0.35, 0.27), scale=30.0), (0.24, 0.12, 0.08), 0.75, 6.0, salt=salt,
                  lo=0.48, hi=0.6)
    lin = stained(lin, (0.20, 0.16, 0.11), 0.6, 16.0, salt=salt + 3, lo=0.55, hi=0.64)
    prof = [(0.0, 0.0), (0.06, 0.003), (0.085, 0.02), (0.092, 0.05), (0.08, 0.085), (0.05, 0.11),
            (0.020, 0.125), (0.018, 0.133), (0.028, 0.143), (0.040, 0.160)]
    body = gathered_bag(name + "_cloth", prof, lin, salt, folds=11, fold_amp=0.35, neck=0.72, lobes=4,
                        lobe_amp=0.65, lobe_h=0.018, lean=(0.02, 0.006), disp=(0.006, 0.05))
    st = C.M("rope", colour=(0.45, 0.36, 0.22))
    parts = [body] + neck_cord(name + "_str", 0.131, 0.019, st, 0.0013, salt,
                               ends=((0.03, -0.07), (0.06, -0.05)), turns=3)
    return group(name, parts)


def miller_flour_sack(name="FlourSack", salt=181):
    """A white linen flour sack, tied at the neck with cord, soft and a
    little slumped, dusted with flour, a small spill of flour at its foot."""
    lin = stained(C.M("linen", colour=(0.44, 0.41, 0.35), scale=22.0), (0.66, 0.64, 0.59), 0.7, 6.0, salt=salt,
                  lo=0.45, hi=0.65)
    lin = stained(lin, (0.36, 0.33, 0.27), 0.35, 4.0, below=0.05, soft=0.015, salt=salt + 2)
    prof = [(0.0, 0.0), (0.12, 0.004), (0.16, 0.04), (0.165, 0.12), (0.15, 0.22), (0.11, 0.30),
            (0.050, 0.345), (0.040, 0.36), (0.055, 0.385), (0.075, 0.43)]
    body = gathered_bag(name + "_sack", prof, lin, salt, folds=9, fold_amp=0.30, neck=0.78, lobes=3,
                        lobe_amp=0.40, lobe_h=0.022, lean=(0.05, -0.015), slump=0.16, disp=(0.012, 0.08))
    cord = C.M("rope", colour=(0.50, 0.40, 0.26))
    z_neck = 0.355 - 0.12 * 0.43 * (0.355 / 0.43 - 0.35) ** 2
    parts = [body] + neck_cord(name + "_cord", z_neck, 0.042, cord, 0.0028, salt,
                               ends=((0.10, -0.16), (0.16, -0.10)))
    # the spill: a low drift of flour on the ground in front
    r = C.rng(salt)
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=1.0)
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x)
        rr = v.co.length * (1 + 0.25 * math.sin(3 * a + 1) + 0.15 * math.sin(5 * a))
        v.co = Vector((rr * 0.06 * math.cos(a), rr * 0.04 * math.sin(a), 0.0))
    sp = C.from_bmesh(name + "_spill", bm, C.M("flour", colour=(0.50, 0.48, 0.44)), True)
    C.subsurf(sp, 3)
    C.apply_all(sp)
    for v in sp.data.vertices:
        d = math.hypot(v.co.x / 0.06, v.co.y / 0.04)
        v.co.z = 0.006 * max(0.0, 1 - d) ** 1.5 * (0.6 + 0.8 * noise.noise(v.co * 60))
    sp.location = (0.10, -0.17, 0.0)
    parts.append(sp)
    return group(name, parts)


def grain_sack(name="GrainSack", salt=191):
    """A rough burlap grain sack, half full and slumped over, tied with
    cord, dark with damp and mud at the bottom, a few loose grains of wheat
    spilled at its foot."""
    hes = C.M("hessian", colour=(0.62, 0.48, 0.31), scale=9.0)
    mud = stained(hes, (0.07, 0.05, 0.03), 0.95, 5.0, below=0.10, soft=0.02, salt=salt)
    prof = [(0.0, 0.0), (0.15, 0.004), (0.19, 0.04), (0.19, 0.11), (0.16, 0.19), (0.10, 0.26),
            (0.045, 0.30), (0.038, 0.315), (0.055, 0.34), (0.08, 0.40)]
    body = gathered_bag(name + "_sack", prof, mud, salt, folds=8, fold_amp=0.32, neck=0.78, lobes=3,
                        lobe_amp=0.30, lobe_h=0.018, lean=(0.06, 0.02), slump=0.30, disp=(0.018, 0.08))
    cord = C.M("rope", colour=(0.40, 0.31, 0.19))
    parts = [body]
    # the neck has fallen over with the lean: find where it ended up
    zt = 0.315 - 0.30 * 0.40 * (0.315 / 0.40 - 0.35) ** 2
    lx = 0.06 * (0.315 / 0.40) ** 2
    ly = 0.02 * (0.315 / 0.40) ** 2
    nc = neck_cord(name + "_cord", 0.0, 0.040, cord, 0.0030, salt, ends=((0.06, -0.16), (0.12, -0.12)))
    for o in nc:
        for v in o.data.vertices:
            v.co.x += lx
            v.co.y += ly
            v.co.z += zt
            v.co.z = max(v.co.z, 0.003)
    parts += nc
    # loose grains: a single mesh of small wheat grains
    r = C.rng(salt)
    bm = bmesh.new()
    for k in range(90):
        a = r.uniform(-2.2, -0.6)
        d = r.uniform(0.20, 0.30) * (1 + 0.3 * r.random())
        x, y = d * math.cos(a) + 0.04, d * math.sin(a)
        res = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=1.0)
        rot = Matrix.Rotation(r.uniform(0, 6.28), 4, "Z")
        for v in res["verts"]:
            v.co = rot @ Vector((v.co.x * 0.0035, v.co.y * 0.0018, v.co.z * 0.0016)) + Vector((x, y, 0.0015))
    gr = C.from_bmesh(name + "_grains", bm, C.M("bread", colour=(0.58, 0.40, 0.18)), True)
    parts.append(gr)
    return group(name, parts)


# --------------------------------------------------------------------------
# P-salted-pork-keg
# --------------------------------------------------------------------------
def salted_pork_keg(name="PorkKeg", salt=201):
    """A small oak keg of salted pork, two iron hoops, half empty: salt
    over the meat well below the rim, the lid of three boards knocked
    ajar and resting tilted on the rim, white salt crusted round the rim
    and spilled on the ground at its foot."""
    h = 0.32
    parts, rad = stave_vessel(name, r_mid=0.125, r_end=0.108, h=h, staves=16,
                              hoops=((0.13, 0.035), (0.87, 0.035)), wall=0.012, salt=salt,
                              iron=C.M("iron", kind="forged"),
                              level=0.50, contents=C.M("coarse_salt", colour=(0.62, 0.61, 0.58)))
    r = C.rng(salt)
    zl = h * 0.50
    # meat breaking through the salt
    for k in range(4):
        a = r.uniform(0, 2 * math.pi)
        d = r.uniform(0, rad(zl) - 0.05)
        bm = bmesh.new()
        _bm_box(bm, (r.uniform(0.05, 0.07), r.uniform(0.035, 0.05), 0.03), (0, 0, 0))
        pc = C.from_bmesh("%s_pork%d" % (name, k), bm, C.M("salt_pork"))
        C.add_mod(pc, "BEVEL", width=0.008, segments=3, limit_method="NONE")
        C.subsurf(pc, 1)
        C.apply_all(pc)
        displace(pc, 0.004, 0.025, salt + k, levels=0)
        pc.location = (d * math.cos(a), d * math.sin(a), zl + 0.004)
        pc.rotation_euler = (r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), r.uniform(0, 3))
        parts.append(pc)
    # salt crust round the inside of the rim: a lumpy ring
    rc = rad(h) - 0.006
    crust = C.lathe(name + "_crust", [(rc - 0.010, h - 0.006), (rc - 0.002, h - 0.001), (rc + 0.006, h + 0.003),
                                      (rc + 0.008, h - 0.004), (rc + 0.002, h - 0.016)], 64,
                    C.M("coarse_salt", colour=(0.70, 0.69, 0.66)), True)
    displace(crust, 0.004, 0.012, salt, kind="VORONOI", levels=1)
    displace(crust, 0.0015, 0.004, salt + 1, levels=0)
    parts.append(crust)
    for k in range(60):
        a = r.uniform(0, 2 * math.pi)
        g = C.lathe("%s_g%d" % (name, k), [(0, 0), (0.004, 0), (0.002, 0.003), (0, 0.004)], 6,
                    C.M("coarse_salt", colour=(0.70, 0.69, 0.66)))
        if k < 14:
            R = rad(h) + r.uniform(-0.008, 0.004)
            g.location = (R * math.cos(a), R * math.sin(a), h + 0.001)
        else:
            R = rad(0) + r.uniform(0.01, 0.07)
            a = r.uniform(-2.6, -0.8)
            g.location = (R * math.cos(a), R * math.sin(a), 0.0)
        g.scale = [r.uniform(0.6, 1.6)] * 3
        g.rotation_euler = (r.uniform(0, 3), r.uniform(0, 3), 0)
        parts.append(g)
    # the lid: three boards in a disc, knocked half off and leaning on the rim
    lr = rad(h) - 0.004
    boards = []
    for k, (y0, y1) in enumerate(((-lr, -lr / 3), (-lr / 3 + 0.0015, lr / 3 - 0.0015), (lr / 3, lr))):
        pts = []
        for j in range(17):
            yy = y0 + (y1 - y0) * j / 16
            xx = math.sqrt(max(0.0, lr * lr - yy * yy))
            pts.append((xx, yy))
        poly = pts + [(-x, y) for (x, y) in pts[::-1]]
        bm = bmesh.new()
        vs = [bm.verts.new((x, y, 0.0)) for (x, y) in poly]
        f = bm.faces.new(vs)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
            v.co.z = 0.014
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        b = C.from_bmesh("%s_lid%d" % (name, k), bm, C.M("oak", age="worn", scale=3.0))
        C.add_mod(b, "BEVEL", width=0.002, segments=2, limit_method="NONE")
        C.apply_all(b)
        b["tone"] = r.random()
        boards.append(b)
    cleat = C.box_mesh(name + "_cleat", (0.025, lr * 1.5, 0.012), (0.0, 0.0, 0.020), C.M("oak", age="dark", scale=3.0))
    C.add_mod(cleat, "BEVEL", width=0.002, segments=2, limit_method="NONE")
    C.apply_all(cleat)
    lid = group(name + "_lid", boards + [cleat])
    lid.location = (lr * 0.55, -lr * 0.25, h - 0.006)
    lid.rotation_euler = (math.radians(-6), math.radians(14), math.radians(20))
    parts.append(lid)
    return group(name, parts)


# --------------------------------------------------------------------------
# P-loose-wall-brick
# --------------------------------------------------------------------------
def loose_wall_brick(name="LooseBrick", salt=211):
    """One rough-cut grey-brown building stone the size of a large brick,
    corners knocked off, faces pitted, crumbs of old lime mortar still
    stuck to its bed and one end."""
    W, D, H = 0.22, 0.105, 0.07
    r = C.rng(salt)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=6, use_grid_fill=True)
    for v in bm.verts:
        v.co = Vector((v.co.x * W, v.co.y * D, v.co.z * H + H / 2))
    # knock off corners and an edge with angled cuts
    cuts = [((W / 2 - 0.018, -D / 2 + 0.012, H - 0.010), (1, -1, 1)),
            ((-W / 2 + 0.010, D / 2 - 0.016, H - 0.016), (-1, 1, 0.8)),
            ((W / 2 - 0.012, D / 2 - 0.008, 0.012), (1, 1, -1)),
            ((-W / 2 + 0.02, -D / 2 + 0.006, H - 0.004), (-0.6, -1, 1.2))]
    for co, no in cuts:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=Vector(no).normalized(), clear_outer=True)
        edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.holes_fill(bm, edges=edges)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    st = C.from_bmesh(name + "_stone", bm, C.M("limestone", scale=4.0, grime=1.4, tint=(0.62, 0.56, 0.48)))
    C.add_mod(st, "BEVEL", width=0.003, segments=2, limit_method="ANGLE")
    C.apply_all(st)
    C.add_mod(st, "REMESH", mode="SMOOTH", octree_depth=7, use_smooth_shade=True)
    C.apply_all(st)
    displace(st, 0.004, 0.02, salt, kind="VORONOI", levels=0)
    displace(st, 0.0015, 0.006, salt + 1, levels=0)
    low = min(v.co.z for v in st.data.vertices)
    for v in st.data.vertices:
        v.co.z -= low
    parts = [st]
    mort = C.M("mortar", colour=(0.44, 0.41, 0.36))
    for k in range(22):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        s = r.uniform(0.004, 0.011)
        for v in bm.verts:
            v.co = Vector((v.co.x * s * r.uniform(1.0, 1.8), v.co.y * s, v.co.z * s * 0.45))
        cr = C.from_bmesh("%s_m%d" % (name, k), bm, mort, True)
        displace(cr, s * 0.25, s * 2.0, salt + k, levels=0)
        if k < 12:       # on the top bed
            cr.location = (r.uniform(-W / 2 + 0.02, W / 2 - 0.03), r.uniform(-D / 2 + 0.012, D / 2 - 0.012), H - 0.003)
        elif k < 18:     # on the end face
            cr.location = (W / 2 - 0.002, r.uniform(-D / 2 + 0.01, D / 2 - 0.01), r.uniform(0.012, H - 0.01))
            cr.rotation_euler = (0, math.radians(90), 0)
        else:            # fallen crumbs
            cr.location = (W / 2 + r.uniform(0.01, 0.05), r.uniform(-0.07, -0.02), 0.0)
        parts.append(cr)
    return group(name, parts)


# --------------------------------------------------------------------------
# folded cloths
# --------------------------------------------------------------------------
def _fold(p, axis, at, rf, layer):
    """Fold point p (Vector) over the line axis = at, the far side laid back
    on top with a rounded fold of radius rf."""
    s = (p[axis] - at)
    if s <= 0:
        return p
    q = p.copy()
    zb = p.z
    if s < math.pi * rf:
        a = s / rf
        q[axis] = at + rf * math.sin(a)
        q.z = zb + rf * (1 - math.cos(a))
    else:
        q[axis] = at - (s - math.pi * rf)
        q.z = zb + 2 * rf
    return q


def folded_cloth(name, w, d, mat, layer=0.003, folds=("x", "y"), salt=0, crumple=0.004, lift=0.012, n=72):
    """A cloth w x d folded in half once or twice (folds over x = 0 then
    y = 0), crumpled, its top corner lifting. UVs follow the flat cloth."""
    r = C.rng(salt)

    def fn(x, y):
        p = Vector((x, y, 0.0))
        nz = noise.noise(Vector((x * 9 + salt, y * 9, 0)))
        p.z += crumple * 0.25 * (nz + 1)
        rf = layer * 0.75
        if "x" in folds:
            p = _fold(p, 0, 0.0, rf, layer)
        if "y" in folds:
            p = _fold(p, 1, 0.0, rf * 2.0, layer)
        # top layer corner (from the far corner of the flat cloth) lifts
        k = max(0.0, (x / (w / 2)) * (y / (d / 2)))
        p.z += lift * k ** 3
        return (p.x, p.y, p.z)
    ob = sheet(name, w, d, n, n, mat, fn, thick=layer * 0.8, offset=0.0)
    C.apply_all(ob)
    displace(ob, crumple * 0.3, 0.03, salt, levels=0)
    low = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z -= low - layer * 0.4
    return ob


def armor_polishing_cloth(name="PolishCloth", salt=221):
    """A soft square of grey wool folded in four, crumpled from use, dark
    blotches of metal polish worked into it, worn thin and fraying at the
    corners."""
    wo = C.M("wool", colour=(0.13, 0.13, 0.125), scale=6.0)
    m = stained(wo, (0.025, 0.025, 0.022), 0.85, 6.0, salt=salt, lo=0.52, hi=0.60)
    m = stained(m, (0.22, 0.21, 0.19), 0.6, 14.0, salt=salt + 4, lo=0.58, hi=0.66)
    cl = folded_cloth(name + "_cloth", 0.30, 0.30, m, layer=0.004, salt=salt, crumple=0.006, lift=0.02)
    parts = [cl]
    # a few loose threads at the worn corners
    r = C.rng(salt)
    bb = [v.co for v in cl.data.vertices]
    x1 = max(p.x for p in bb)
    y0 = min(p.y for p in bb)
    for k in range(10):
        st = Vector((x1 - r.uniform(0, 0.01), y0 + r.uniform(0, 0.02), 0.002))
        e = st + Vector((r.uniform(0.005, 0.02), r.uniform(-0.02, -0.004), 0))
        parts.append(wire("%s_th%d" % (name, k), [st, st.lerp(e, 0.5) + Vector((0, 0, 0.001)), e], 0.0004,
                          C.M("wool", colour=(0.16, 0.16, 0.15), scale=6.0), res=3, bevel_res=1))
    return group(name, parts)


def _blanket_mat():
    """Blue wool with a cream border and a repeating woven pattern in it
    (a stepped zigzag), read from the flat cloth's UVs. No devices."""
    key = ("_blanket",)
    if key in C._MATS:
        return C._MATS[key]
    b = C._NB("saddle_blanket")
    blue, cream, dk = (0.012, 0.026, 0.11), (0.52, 0.46, 0.33), (0.008, 0.016, 0.06)
    b.pbr("caban", scale=8.0, flat=(1, 1, 1), weave=0.35, nor_strength=1.2, rough_add=0.3)
    uvn = b.n("ShaderNodeUVMap")
    sep = b.n("ShaderNodeSeparateXYZ")
    b.link(uvn.outputs[0], sep.inputs[0])
    u, v = sep.outputs["X"], sep.outputs["Y"]
    bw = 0.13                           # border width as a fraction of the cloth

    def band_layer(t, c, period):
        """t runs along the band, c across it (0 at the edge)."""
        inb = b.math("LESS_THAN", c, bw)
        cc = b.math("DIVIDE", c, bw)                         # 0..1 across the band
        tri = b.math("ABSOLUTE", b.math("SUBTRACT", b.math("FRACT", b.math("DIVIDE", t, period)), 0.5))
        tri = b.math("MULTIPLY", tri, 2.0)                   # 0..1 zigzag
        zz = b.math("ADD", 0.25, b.math("MULTIPLY", tri, 0.5))
        line = b.math("LESS_THAN", b.math("ABSOLUTE", b.math("SUBTRACT", cc, zz)), 0.09)
        edge = b.math("MAXIMUM", b.math("LESS_THAN", cc, 0.10), b.math("GREATER_THAN", cc, 0.88))
        return inb, b.math("MAXIMUM", line, edge)
    lays = []
    for t, c in ((u, v), (u, b.math("SUBTRACT", 1.0, v)), (v, u), (v, b.math("SUBTRACT", 1.0, u))):
        lays.append(band_layer(t, c, 0.06))
    inb = lays[0][0]
    pat = b.math("MULTIPLY", lays[0][0], lays[0][1])
    for ib, ln in lays[1:]:
        inb = b.math("MAXIMUM", inb, ib)
        pat = b.math("MAXIMUM", pat, b.math("MULTIPLY", ib, ln))
    col = b.mix(inb, blue, cream)
    col = b.mix(pat, col, dk)
    weave = b.bsdf.inputs["Base Color"].links[0].from_socket
    col = b.mix(1.0, col, weave, "MULTIPLY")
    b.link(col, b.bsdf.inputs["Base Color"])
    b.set(Sheen_Weight=0.1, Sheen_Roughness=0.9, Specular_IOR_Level=0.15)
    C._MATS[key] = b.m
    return b.m


def embroidered_saddle_blanket(name="SaddleBlanket", salt=231):
    """A heavy woollen saddle blanket folded in four: deep blue with a cream
    border woven with a repeating stepped zigzag. No lettering, no devices."""
    cl = folded_cloth(name + "_cloth", 0.72, 0.60, _blanket_mat(), layer=0.008, salt=salt, crumple=0.008,
                      lift=0.015, n=90)
    return group(name, [cl])


# --------------------------------------------------------------------------
# P-day-old-bread-basket
# --------------------------------------------------------------------------
def loaf(name, R=0.065, H=0.05, salt=0, slash=True):
    """A round loaf, its crust cracked across the top and a little dry."""
    r = C.rng(salt)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1.0)
    for v in bm.verts:
        z = v.co.z
        zz = (z + 1) / 2
        # flat bottom, domed top, a bulge where the crust burst
        rad = R * (1.0 if z > -0.2 else 1.0 - 0.15 * ((-0.2 - z) / 0.8) ** 2)
        v.co = Vector((v.co.x * rad, v.co.y * rad, max(0.0, z) * H + min(0.0, z) * H * 0.18 + H * 0.18))
    ob = C.from_bmesh(name, bm, C.M("bread", colour=(0.36, 0.17, 0.055)), True)
    displace(ob, 0.003, 0.03, salt, levels=0)
    if slash:
        # a cross of burst crust: pull verts in along two lines on the top
        a0 = r.uniform(0, 3)
        for v in ob.data.vertices:
            if v.co.z > H * 0.6:
                x = v.co.x * math.cos(a0) + v.co.y * math.sin(a0)
                y = -v.co.x * math.sin(a0) + v.co.y * math.cos(a0)
                d = min(abs(x), abs(y))
                v.co.z -= 0.006 * math.exp(-(d / 0.004) ** 2)
    low = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z -= low
    return ob


def day_old_bread_basket(name="BreadBasket", salt=241):
    """A shallow oval basket woven of peeled willow round upright stakes,
    with a thick twisted rim; three round loaves gone a little dry, their
    crusts cracked, and a linen napkin tucked in down one side."""
    r = C.rng(salt)
    RX, RY, Hb = 0.20, 0.15, 0.075
    willow = C.M("oak", age="new", scale=8.0)
    willow2 = C.M("straw", colour=(0.60, 0.45, 0.24), var=0.2)
    parts = []
    N = 30
    rows = 11
    wr = Hb / rows / 2

    def ell(a, k=1.0):
        return Vector((RX * k * math.cos(a), RY * k * math.sin(a), 0))
    # stakes
    for s in range(N):
        a = 2 * math.pi * s / N
        p0 = ell(a, 0.82)
        p1 = ell(a, 1.0)
        pts = [Vector((0, 0, 0.004)).lerp(p0, 0.7) + Vector((0, 0, 0.004)), p0 + Vector((0, 0, 0.006)),
               p1 * 0.97 + Vector((0, 0, 0.02)), p1 * 1.04 + Vector((0, 0, Hb))]
        parts.append(wire("%s_stake%d" % (name, s), pts, 0.0028, willow, res=4, bevel_res=2))
    # weavers: rings going in and out past the stakes
    for k in range(rows):
        z = 0.012 + k * (Hb - 0.012) / rows
        f = z / Hb
        kk = 0.86 + 0.18 * f
        pts = []
        M_ = 4 * N
        for j in range(M_):
            a = 2 * math.pi * j / M_
            off = 1 + 0.035 * math.cos(N * a / 2 * 2 / 2 * 2 / 2 + k * math.pi) * 0.6
            p = ell(a, kk * (1 + 0.020 * math.cos(N / 2 * a * 2 / 2 + k * math.pi)))
            p.z = z + 0.0008 * math.sin(3 * a + k)
            pts.append(p)
        parts.append(wire("%s_w%d" % (name, k), pts, wr * 0.95, willow2 if k % 3 else willow, cyclic=True,
                          res=2, bevel_res=2))
    # base: a woven oval mat
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=64, radius=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * RX * 0.86, v.co.y * RY * 0.86, 0.004))
    base = C.from_bmesh(name + "_base", bm, willow2)
    C.add_mod(base, "SOLIDIFY", thickness=0.006, offset=-1.0)
    C.apply_all(base)
    parts.append(base)
    # rim: two thick rods twisted together round the top
    for t in range(2):
        pts = []
        for j in range(160):
            a = 2 * math.pi * j / 160
            p = ell(a, 1.04 + 0.0)
            tw = a * 14 + t * math.pi
            p += Vector((math.cos(a), math.sin(a), 0)) * 0.005 * math.cos(tw)
            p.z = Hb + 0.004 + 0.005 * math.sin(tw)
            pts.append(p)
        parts.append(wire("%s_rim%d" % (name, t), pts, 0.0055, willow, cyclic=True, res=2, bevel_res=3))
    # napkin first, then the loaves on it
    lin = C.M("linen", colour=(0.40, 0.37, 0.30), scale=30.0)

    def nap(x, y):
        # a cloth laid in the basket's left half, hanging over the rim
        X = -0.05 + x
        Y = y
        inside = ((X / (RX * 0.85)) ** 2 + (Y / (RY * 0.85)) ** 2)
        if inside < 1:
            z = 0.012 + 0.03 * inside ** 2
        else:
            # up over the rim then down the outside
            d = math.sqrt(inside) - 1
            z = Hb + 0.012 - 0.6 * d * 0.25 if d < 0.15 else Hb + 0.010 - (d - 0.15) * 0.45
            k = 1 + d * 0.4
            X, Y = X * k, Y * k
        z += 0.004 * noise.noise(Vector((x * 20 + salt, y * 20, 0)))
        return (X, Y, max(0.002, z))
    nk = sheet(name + "_napkin", 0.30, 0.34, 40, 44, lin, nap, thick=0.0012)
    C.apply_all(nk)
    displace(nk, 0.003, 0.03, salt, levels=0)
    parts.append(nk)
    for k, (x, y, R) in enumerate(((-0.07, -0.04, 0.066), (0.07, 0.02, 0.062), (-0.02, 0.06, 0.060))):
        lf = loaf("%s_loaf%d" % (name, k), R, R * 0.75, salt + k)
        lf.location = (x, y, 0.016 if x < 0 else 0.008)
        lf.rotation_euler = (r.uniform(-0.15, 0.15), r.uniform(-0.15, 0.15), r.uniform(0, 3))
        parts.append(lf)
    return group(name, parts)


# --------------------------------------------------------------------------
# P-dried-herb-bundle
# --------------------------------------------------------------------------
def dried_herb_bundle(name="HerbBundle", salt=251):
    """A tied bundle of dried kitchen herbs lying on its side: broad grey-
    green sage and fine grey thyme, stems cut square at one end, bound with
    several turns of kitchen string and a loop of string for hanging."""
    r = C.rng(salt)
    stem_m = C.M("herb", colour=(0.20, 0.17, 0.10))
    sage = C.M("herb", colour=(0.13, 0.17, 0.09))
    thyme = C.M("herb", colour=(0.09, 0.11, 0.06))
    parts = []
    leaves = {sage: bmesh.new(), thyme: bmesh.new()}
    tie_x = 0.03
    for k in range(34):
        kind = sage if k % 3 else thyme
        a = r.uniform(0, 2 * math.pi)
        spread = r.uniform(0.2, 1.0)
        L = r.uniform(0.17, 0.23)
        s0 = Vector((-0.02 + r.uniform(-0.004, 0.004), 0.008 * math.cos(a), 0.016 + 0.008 * math.sin(a)))
        s1 = Vector((tie_x, 0.006 * math.cos(a), 0.016 + 0.006 * math.sin(a)))
        e = Vector((L, 0.07 * spread * math.cos(a), 0.016 + 0.05 * spread * math.sin(a)))
        e.z = max(0.003, e.z)
        mid = s1.lerp(e, 0.5) + Vector((0, r.uniform(-0.01, 0.01), r.uniform(-0.004, 0.006)))
        mid.z = max(0.004, mid.z)
        P = catmull([s0, s1, mid, e], 8)
        parts.append(wire("%s_st%d" % (name, k), P, 0.0012 if kind is sage else 0.0008, stem_m, res=3, bevel_res=2))
        bm = leaves[kind]
        n = 10 if kind is sage else 26
        for j in range(n):
            t = 0.35 + 0.65 * j / n
            i = int(t * (len(P) - 1))
            p = P[i]
            tng = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            side = tng.cross(Vector((0, 0, 1)))
            if side.length < 1e-4:
                side = Vector((0, 1, 0))
            side.normalize()
            sgn = 1 if j % 2 else -1
            ln = (r.uniform(0.018, 0.028) if kind is sage else r.uniform(0.005, 0.008)) * (1.1 - 0.4 * t)
            wd = ln * (0.42 if kind is sage else 0.35)
            dirv = (tng * 0.5 + side * sgn * 0.8 + Vector((0, 0, r.uniform(-0.3, 0.4)))).normalized()
            nrm = dirv.cross(tng).normalized()
            if nrm.length < 1e-4:
                nrm = Vector((0, 0, 1))
            wv = dirv.cross(nrm).normalized()
            # a leaf: a curled, pointed oval of six quads
            base = p + dirv * 0.001
            vs = []
            for q in range(5):
                u = q / 4
                hw = wd * math.sin(math.pi * min(0.98, u * 0.95 + 0.05)) * 0.5
                c = base + dirv * ln * u + nrm * (ln * 0.15 * u * u)
                vs.append((c - wv * hw, c + wv * hw))
            vv = [(bm.verts.new(a), bm.verts.new(b)) for (a, b) in vs]
            for q in range(4):
                bm.faces.new((vv[q][0], vv[q + 1][0], vv[q + 1][1], vv[q][1]))
    for m, bm in leaves.items():
        ob = C.from_bmesh(name + "_leaves_" + m.name, bm, m, True)
        C.add_mod(ob, "SOLIDIFY", thickness=0.0004, offset=0.0)
        C.apply_all(ob)
        for v in ob.data.vertices:
            v.co.z = max(0.0006, v.co.z)
        parts.append(ob)
    st = C.M("rope", colour=(0.62, 0.55, 0.40))
    for t in range(4):
        x = tie_x - 0.012 + t * 0.006
        ring = [(x, 0.013 * math.cos(a), 0.016 + 0.012 * math.sin(a)) for a in [j / 20 * 2 * math.pi for j in range(20)]]
        parts.append(wire("%s_tie%d" % (name, t), ring, 0.0011, st, cyclic=True))
    loop = [(tie_x - 0.012, -0.004, 0.028), (-0.02, -0.02, 0.02), (-0.06, -0.035, 0.0012), (-0.10, -0.02, 0.0012),
            (-0.11, 0.015, 0.0012), (-0.08, 0.03, 0.0012), (-0.04, 0.02, 0.006), (tie_x - 0.006, 0.006, 0.028)]
    parts.append(wire(name + "_loop", loop, 0.0011, st))
    return group(name, parts)


# --------------------------------------------------------------------------
# P-winners-ribbon
# --------------------------------------------------------------------------
def winners_ribbon(name="WinnersRibbon", salt=261):
    """A first-place rosette of deep blue silk ribbon: an outer ring of
    pleats, a smaller raised inner ring, a gilded centre boss, and two long
    tails with notched ends trailing from behind. No lettering."""
    blue = C.M("ribbon", colour=(0.008, 0.018, 0.10))
    blue2 = C.M("ribbon", colour=(0.012, 0.028, 0.14))
    parts = []

    def ring(nm, r0, r1, z0, amp, nfold, mat, tilt=0.18):
        def fn(x, y):
            th = (x + 0.5) * 2 * math.pi
            s = y + 0.5
            rr = r0 + (r1 - r0) * s
            z = z0 + amp * s * math.sin(nfold * th) + tilt * (r1 - r0) * (1 - s)
            th2 = th + 0.35 / nfold * math.sin(nfold * th) * s
            return (rr * math.cos(th2), rr * math.sin(th2), z)
        ob = sheet(nm, 1.0, 1.0, nfold * 8, 6, mat, fn, thick=0.0006, offset=0.0)
        C.apply_all(ob)
        return ob
    parts.append(ring(name + "_outer", 0.024, 0.060, 0.004, 0.006, 22, blue))
    parts.append(ring(name + "_inner", 0.016, 0.036, 0.009, 0.004, 16, blue2))
    gold = C.M("gold", hammer=0.3)
    boss = C.lathe(name + "_boss", [(0.0, 0.016), (0.012, 0.0155), (0.0185, 0.0135), (0.0205, 0.0115),
                                    (0.020, 0.010), (0.0, 0.010)], 48, gold, True)
    rim = wire(name + "_bossrim", [(0.0205 * math.cos(a), 0.0205 * math.sin(a), 0.0115)
                                   for a in [j / 40 * 2 * math.pi for j in range(40)]], 0.0012, gold, cyclic=True)
    parts += [boss, rim]
    # tails: from under the rosette, down and apart, notched ends
    for k, (sx, ang, L) in enumerate(((-1, -0.30, 0.16), (1, 0.22, 0.175))):
        wdt = 0.032

        def tail(x, y, sx=sx, ang=ang, L=L):
            f = (y + 0.5)                      # 0 at the rosette, 1 at the end
            end = 1 - 0.18 * (1 - abs(x) / (wdt / 2))  # V notch
            f *= end
            ln = f * L
            a = ang + 0.25 * f * sx
            X = x * math.cos(a) + ln * math.sin(a) + sx * 0.008
            Y = -ln * math.cos(a) + x * math.sin(a) - 0.01
            Z = 0.0035 * (1 - f) ** 2 + 0.0006 + 0.0015 * math.sin(f * 7 + k) * f
            return (X, Y, Z)
        parts.append(sheet("%s_tail%d" % (name, k), wdt, 1.0, 6, 40, blue, tail, thick=0.0006, offset=0.0))
    return group(name, parts)


# --------------------------------------------------------------------------
# metal, wood and leather (batch 2)
# --------------------------------------------------------------------------
def _ring_pts(c, r, n=24, axis="z", ry=None):
    ry = ry if ry is not None else r
    out = []
    for j in range(n):
        a = 2 * math.pi * j / n
        if axis == "z":
            out.append((c[0] + r * math.cos(a), c[1] + ry * math.sin(a), c[2]))
        elif axis == "y":
            out.append((c[0] + r * math.cos(a), c[1], c[2] + ry * math.sin(a)))
        else:
            out.append((c[0], c[1] + r * math.cos(a), c[2] + ry * math.sin(a)))
    return out


def show_bridle(name="ShowBridle", salt=271):
    """A clean dark brown show bridle laid out flat: crownpiece, cheek
    pieces with polished brass buckles, a neatly braided browband, a smooth
    noseband, a jointed snaffle bit with its rings, and the reins looped
    below. Lies on z = 0, the crown toward +Y."""
    lea = C.M("tack", tint=(0.26, 0.14, 0.07))
    brass = C.M("brass")
    steel = C.M("steel", kind="polished")
    parts = []
    wd, th = 0.020, 0.004
    z0 = th / 2 + 0.0005

    def strap(nm, pts, w=wd, z=z0):
        P = catmull([Vector((x, y, z + dz)) for (x, y, dz) in pts], 8)
        parts.append(strip(nm, P, w, th, lea, up=(0, 0, 1)))
    # crownpiece and cheekpieces: one long inverted U
    strap(name + "_crown", [(-0.060, -0.10, 0.006), (-0.066, 0.02, 0.006), (-0.070, 0.14, 0.004),
                            (-0.050, 0.205, 0.0), (0.0, 0.225, 0.0), (0.050, 0.205, 0.0), (0.070, 0.14, 0.004),
                            (0.066, 0.02, 0.006), (0.060, -0.10, 0.006)])
    # browband: a braid of three thin leather strands across the top
    bb = rope(name + "_brow", [(-0.078, 0.150, 0.010), (-0.04, 0.162, 0.010), (0.0, 0.165, 0.010),
                               (0.04, 0.162, 0.010), (0.078, 0.150, 0.010)], 0.0055,
              C.M("tack", tint=(0.20, 0.10, 0.05)), strands=3, twist=1.6, salt=salt, per=8)
    parts.append(bb)
    for sx in (-1, 1):
        lp = C.box_mesh("%s_browloop%d" % (name, sx), (0.010, 0.026, 0.012), (sx * 0.072, 0.148, 0.007), lea)
        C.add_mod(lp, "BEVEL", width=0.003, segments=2, limit_method="NONE")
        C.apply_all(lp)
        parts.append(lp)
    # noseband: a smooth closed oval round below, crossing over the cheeks
    nb = [(0.090 * math.cos(a), -0.045 + 0.032 * math.sin(a), 0.010 + 0.003 * math.cos(a)) for a in
          [j / 40 * 2 * math.pi for j in range(41)]]
    parts.append(strip(name + "_nose", nb, 0.024, th, lea, up=(0, 0, 1)))
    # throatlatch: thinner, from the crown hanging loose to one side
    strap(name + "_throat", [(0.066, 0.17, 0.008), (0.11, 0.12, 0.0), (0.13, 0.03, 0.0), (0.105, -0.02, 0.0)],
          w=0.013)
    # buckles on the cheeks and the noseband
    for k, (x, y, rz) in enumerate(((-0.066, 0.05, 0.03), (0.066, 0.05, -0.03), (0.0, -0.077, math.pi / 2))):
        bk = buckle("%s_bk%d" % (name, k), 0.026, 0.030, 0.0019, brass)
        bk.rotation_euler = (math.radians(90), 0, rz)
        bk.location = (x, y, 0.0085 + (0.004 if k == 2 else 0.0))
        parts.append(bk)
    # snaffle: two rings and a jointed mouthpiece
    for sx in (-1, 1):
        parts.append(wire("%s_ring%d" % (name, sx), _ring_pts((sx * 0.072, -0.118, 0.0045), 0.024, 32), 0.0035,
                          steel, cyclic=True))
    parts.append(wire(name + "_mouth0", [(-0.050, -0.122, 0.006), (-0.025, -0.126, 0.0065), (-0.004, -0.128, 0.007)],
                      0.0052, steel))
    parts.append(wire(name + "_mouth1", [(0.004, -0.128, 0.007), (0.025, -0.126, 0.0065), (0.050, -0.122, 0.006)],
                      0.0052, steel))
    parts.append(wire(name + "_joint", _ring_pts((0.0, -0.128, 0.007), 0.0055, 16, axis="x"), 0.0018, steel,
                      cyclic=True))
    # reins: from each ring, looping down in a long lazy curve
    strap(name + "_reins", [(-0.090, -0.135, 0.004), (-0.12, -0.20, 0.0), (-0.10, -0.29, 0.0), (-0.02, -0.33, 0.0),
                            (0.07, -0.31, 0.0), (0.12, -0.24, 0.0), (0.095, -0.15, 0.004)], w=0.018)
    return group(name, parts)


def iron_stirrup(name="IronStirrup", salt=281):
    """A worn iron stirrup standing on its tread: a rounded-arch frame of
    forged iron, a flat tread with ridges across it, a slot at the top, and
    the brown stirrup leather threaded through it, folded over and falling
    down behind onto the ground with a rusty buckle."""
    iron = C.M("iron", kind="rusted")
    forged = C.M("iron", kind="forged")
    lea = C.M("tack", tint=(0.34, 0.20, 0.10))
    parts = []
    arch = [(-0.056, 0.0, 0.008), (-0.062, 0.0, 0.05), (-0.052, 0.0, 0.10), (-0.028, 0.0, 0.132),
            (0.0, 0.0, 0.142), (0.028, 0.0, 0.132), (0.052, 0.0, 0.10), (0.062, 0.0, 0.05), (0.056, 0.0, 0.008)]
    fr = wire(name + "_arch", arch, 0.0075, forged, res=10, bevel_res=4,
              taper=[1.3, 1.0, 0.95, 0.9, 0.95, 0.9, 0.95, 1.0, 1.3])
    for v in fr.data.vertices:
        v.co.y *= 1.4
    displace(fr, 0.0008, 0.01, salt, levels=0)
    parts.append(fr)
    tr = C.box_mesh(name + "_tread", (0.124, 0.040, 0.008), (0, 0, 0.004), iron)
    C.add_mod(tr, "BEVEL", width=0.0025, segments=2, limit_method="NONE")
    C.subsurf(tr, 1)
    C.apply_all(tr)
    for v in tr.data.vertices:
        v.co.z += 0.006 * (v.co.x / 0.062) ** 2
    displace(tr, 0.0006, 0.01, salt + 1, levels=0)
    parts.append(tr)
    for k in range(4):
        rb = C.box_mesh("%s_rib%d" % (name, k), (0.004, 0.036, 0.003), (-0.039 + k * 0.026, 0, 0.0090), iron)
        for v in rb.data.vertices:
            v.co.z += 0.006 * (v.co.x / 0.062) ** 2
        parts.append(rb)
    eye = wire(name + "_eye", [(-0.020, -0.006, 0.146), (0.020, -0.006, 0.146), (0.022, 0.0, 0.153),
                               (0.020, 0.006, 0.160), (-0.020, 0.006, 0.160), (-0.022, 0.0, 0.153)], 0.0045, forged,
               cyclic=True)
    parts.append(eye)
    # the leather: up through the eye, over in a soft fold, down behind and
    # out across the ground, the buckle on the part lying flat
    pts = [(0.0, 0.0, 0.150), (0.0, 0.002, 0.175), (0.0, 0.012, 0.195), (0.0, 0.030, 0.200), (0.0, 0.046, 0.188),
           (0.0, 0.054, 0.15), (0.0, 0.060, 0.09), (0.0, 0.066, 0.035), (0.004, 0.080, 0.004),
           (0.012, 0.115, 0.0028), (0.03, 0.15, 0.0028), (0.06, 0.18, 0.0028)]
    st = strip(name + "_leather", catmull(pts, 8), 0.024, 0.0045, lea, up=(1, 0, 0))
    displace(st, 0.0008, 0.02, salt, levels=0)
    parts.append(st)
    bk = buckle(name + "_buckle", 0.032, 0.036, 0.0024, iron)
    bk.rotation_euler = (math.radians(90), 0, math.radians(-30))
    bk.location = (0.022, 0.128, 0.0070)
    parts.append(bk)
    return group(name, parts)


def squires_helm(name="SquiresHelm", salt=291):
    """A bright steel helm of the early 1300s standing on its rim: a rounded
    crown rising to a slight point at the back, a visor hinged at the
    temples and closed, with an eye slit and rows of breathing holes, a
    leather lining band at the rim, and a small plume of red feathers in a
    brass holder on top. Nothing inside it."""
    steel = C.M("steel", kind="polished")
    dark = C.M("iron", kind="forged")
    SX, SY, SZ = 0.105, 0.125, 0.150

    def shape(v, k=1.0):
        x, y, z = v.co.x, v.co.y, v.co.z
        z2 = z + 0.22 * max(0.0, z) ** 4
        y2 = y + 0.10 * max(0.0, z) ** 3
        v.co = Vector((x * SX * k, y2 * SY * k, z2 * SZ * k))

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
    kill = [f for f in bm.faces if f.calc_center_median().z < -0.38 or
            (f.calc_center_median().y < -0.30 and -0.40 < f.calc_center_median().z < 0.42)]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    for v in bm.verts:
        shape(v)
    shell = C.from_bmesh(name + "_shell", bm, steel, True)
    shell.data.materials.append(dark)
    C.add_mod(shell, "SOLIDIFY", thickness=0.0028, offset=-1.0, material_offset=1, use_rim=True)
    C.apply_all(shell)
    parts = [shell]
    # visor: the front of a slightly larger shell, a slit for the eyes
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
    keep = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.y < -0.18 and -0.44 < c.z < 0.48 and not (0.10 < c.z < 0.17 and abs(c.x) < 0.62):
            keep.append(f)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context="FACES")
    for v in bm.verts:
        shape(v, 1.045)
        # the visor's lower half juts forward a little
        if v.co.z < 0.0:
            v.co.y -= 0.012 * min(1.0, -v.co.z / 0.05)
    vis = C.from_bmesh(name + "_visor", bm, steel, True)
    vis.data.materials.append(dark)
    C.add_mod(vis, "SOLIDIFY", thickness=0.0025, offset=-1.0, material_offset=1, use_rim=True)
    C.apply_all(vis)
    parts.append(vis)
    # breathing holes: small dark dots in rows on the lower right of the visor
    for row in range(3):
        for k in range(5):
            a = math.radians(-60 + k * 9 + row * 3)
            z = -0.025 - row * 0.012
            rr = 1.07 * SX * math.sqrt(max(0.0, 1 - (z / SZ) ** 2))
            p = Vector((math.sin(a) * rr * 0.95 + 0.012, -math.cos(a) * rr * SY / SX * 0.95 - 0.006, z))
            h = C.lathe("%s_hole%d%d" % (name, row, k), [(0, 0), (0.0016, 0), (0.0016, 0.001), (0, 0.001)], 10,
                        C.M("dark"), True)
            h.location = p
            h.rotation_euler = (math.radians(90), 0, a)
            parts.append(h)
    # pivots at the temples
    for sx in (-1, 1):
        pv = C.lathe("%s_pivot%d" % (name, sx), [(0, 0.0), (0.006, 0.0), (0.0055, 0.0025), (0, 0.0035)], 20, steel)
        pv.rotation_euler = (0, math.radians(90 * sx), 0)
        pv.location = (sx * SX * 1.035, -0.006, 0.020)
        parts.append(pv)
    # lining band: leather showing at the rim, riveted
    zb = -0.38 * SZ
    rb = [(SX * 0.93 * math.cos(a), SY * 0.93 * math.sin(a), zb + 0.006) for a in
          [j / 60 * 2 * math.pi for j in range(61)]]
    parts.append(strip(name + "_lining", rb, 0.012, 0.0025, C.M("tack", tint=(0.30, 0.17, 0.08)),
                       up=lambda i, t: (0, 0, 1) if False else (math.cos(t * 2 * math.pi), math.sin(t * 2 * math.pi), 0)))
    for k in range(14):
        a = 2 * math.pi * k / 14
        rv = C.lathe("%s_rivet%d" % (name, k), [(0, 0), (0.0022, 0), (0.0018, 0.0012), (0, 0.0016)], 10, steel)
        rr = Vector((SX * 0.935 * math.cos(a), SY * 0.935 * math.sin(a), zb + 0.010))
        rv.location = rr
        rv.rotation_euler = Vector((math.cos(a), math.sin(a), 0)).to_track_quat("Z", "Y").to_euler()
        parts.append(rv)
    # plume holder and feathers
    top = Vector((0.0, 0.10 * SY, SZ * 1.22))
    tube = C.lathe(name + "_tube", [(0.0055, 0.0), (0.0055, 0.022), (0.0068, 0.024), (0.0068, 0.027), (0.0, 0.027)],
                   20, C.M("brass"), True)
    tube.location = top - Vector((0, 0, 0.004))
    tube.rotation_euler = (math.radians(-18), 0, 0)
    parts.append(tube)
    r = C.rng(salt)
    fm = C.M("feather", colour=(0.30, 0.015, 0.012))
    bmf = bmesh.new()
    base = top + Vector((0, 0.006, 0.024))
    for k in range(16):
        a = r.uniform(-0.7, 0.7)
        L = r.uniform(0.07, 0.12)
        spine = []
        for j in range(9):
            u = j / 8
            spine.append(base + Vector((math.sin(a) * L * 0.35 * u, L * 0.85 * u ** 1.3, L * 0.55 * math.sin(u * 2.1))))
        for j in range(8):
            p, q = spine[j], spine[j + 1]
            tng = (q - p).normalized()
            side = tng.cross(Vector((0, 0, 1)))
            if side.length < 1e-4:
                side = Vector((1, 0, 0))
            side.normalize()
            w0 = 0.016 * math.sin(math.pi * min(1.0, j / 8 * 0.9 + 0.1))
            w1 = 0.016 * math.sin(math.pi * min(1.0, (j + 1) / 8 * 0.9 + 0.1))
            droop = Vector((0, 0, -0.004))
            vs = [bmf.verts.new(p - side * w0 + droop * (w0 / 0.012)), bmf.verts.new(q - side * w1 + droop * (w1 / 0.012)),
                  bmf.verts.new(q + side * w1 + droop * (w1 / 0.012)), bmf.verts.new(p + side * w0 + droop * (w0 / 0.012))]
            vm = [bmf.verts.new(p), bmf.verts.new(q)]
            bmf.faces.new((vs[0], vs[1], vm[1], vm[0]))
            bmf.faces.new((vm[0], vm[1], vs[2], vs[3]))
    fe = C.from_bmesh(name + "_plume", bmf, fm, True)
    C.add_mod(fe, "SOLIDIFY", thickness=0.0008, offset=0.0)
    C.apply_all(fe)
    displace(fe, 0.002, 0.02, salt, levels=1)
    parts.append(fe)
    g = group(name, parts)
    g.location.z = 0.38 * SZ
    g.rotation_euler = (math.radians(3), 0, math.radians(0))
    return g


def barrel_lid_shield(name="LidShield", salt=301):
    """A round shield the blacksmith's daughter made from a barrel lid,
    lying face down to show how it was made: five rough oak boards, two
    battens nailed across, a leather handle strap riveted between them,
    and an iron hoop beaten round the edge, scuffed and dented."""
    R, T = 0.30, 0.020
    r = C.rng(salt)
    oak = C.M("planks", kind="weathered", scale=1.2)
    parts = []
    n = 5
    for k in range(n):
        y0 = -R + 2 * R * k / n + 0.0015
        y1 = -R + 2 * R * (k + 1) / n - 0.0015
        pts = []
        for j in range(21):
            yy = y0 + (y1 - y0) * j / 20
            xx = math.sqrt(max(0.0, (R - 0.004) ** 2 - yy * yy))
            pts.append((xx, yy))
        poly = pts + [(-x, y) for (x, y) in pts[::-1]]
        bm = bmesh.new()
        vs = [bm.verts.new((x, y, 0.0)) for (x, y) in poly]
        f = bm.faces.new(vs)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
            v.co.z = T + r.uniform(-0.002, 0.001)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        b = C.from_bmesh("%s_board%d" % (name, k), bm, oak)
        C.add_mod(b, "BEVEL", width=0.0025, segments=2, limit_method="NONE")
        C.apply_all(b)
        C.add_mod(b, "REMESH", mode="SHARP", octree_depth=7)
        C.apply_all(b)
        displace(b, 0.0015, 0.05, salt + k, levels=0)
        b.location.z = r.uniform(-0.0015, 0.0015)
        parts.append(b)
    # iron rim hoop: round the edge, lapping a little over both faces
    hoop = C.lathe(name + "_hoop", [(R - 0.010, -0.002), (R + 0.003, -0.002), (R + 0.004, T + 0.002),
                                    (R - 0.010, T + 0.002), (R - 0.010, T - 0.001), (R + 0.0005, T - 0.001),
                                    (R + 0.0005, 0.001), (R - 0.010, 0.001)], 128, C.M("iron", kind="rusted"), False,
                   jitter=0.004, salt=salt)
    displace(hoop, 0.0012, 0.03, salt, levels=0)
    parts.append(hoop)
    # battens on the back (the side facing up), nailed
    for k, x in enumerate((-0.12, 0.12)):
        L = 2 * math.sqrt(R * R - x * x) - 0.05
        bt = C.box_mesh("%s_batten%d" % (name, k), (0.05, L, 0.018), (x, 0, T + 0.009), C.M("oak", age="dark", scale=2.0))
        C.add_mod(bt, "BEVEL", width=0.004, segments=2, limit_method="NONE")
        C.apply_all(bt)
        displace(bt, 0.001, 0.04, salt + 10 + k, levels=1)
        parts.append(bt)
        for j in range(5):
            y = -L / 2 + 0.03 + j * (L - 0.06) / 4
            nl = C.lathe("%s_nail%d%d" % (name, k, j), [(0, 0), (0.0045, 0), (0.004, 0.0015), (0, 0.0022)], 8,
                         C.M("iron", kind="forged"))
            nl.location = (x + r.uniform(-0.01, 0.01), y, T + 0.018)
            parts.append(nl)
    # handle strap between the battens, standing in a loop
    lea = C.M("tack", tint=(0.32, 0.18, 0.09))
    pts = [(-0.085, 0.0, T + 0.002), (-0.06, 0.0, T + 0.030), (0.0, 0.0, T + 0.045), (0.06, 0.0, T + 0.030),
           (0.085, 0.0, T + 0.002)]
    parts.append(strip(name + "_strap", catmull(pts, 8), 0.035, 0.005, lea, up=(0, 1, 0)))
    for sx in (-1, 1):
        rv = C.lathe("%s_srivet%d" % (name, sx), [(0, 0), (0.005, 0), (0.0045, 0.0018), (0, 0.0026)], 10,
                     C.M("iron", kind="forged"))
        rv.location = (sx * 0.080, 0.0, T + 0.0045)
        parts.append(rv)
    g = group(name, parts)
    g.rotation_euler = (math.radians(4), math.radians(-3), 0)
    g.location.z = 0.012
    return g


def village_square_torch(name="SquareTorch", salt=311):
    """A wooden torch, burnt out: a straight stick of ash, the head a fat
    wrap of oil-soaked rag bound round and round, blackened and charred,
    scorch climbing the wood below it, a grip of twine wound near the foot."""
    L = 0.58
    wood = C.M("oak", age="new", scale=4.0)
    stick = C.lathe(name + "_stick", [(0.0, 0.0), (0.014, 0.0), (0.0155, 0.01), (0.015, L * 0.5), (0.0135, L - 0.02),
                                      (0.0, L)], 20, wood, True, jitter=0.03, salt=salt)
    displace(stick, 0.0008, 0.03, salt, levels=1)
    char = C.lathe(name + "_scorch", [(0.0158, L * 0.58), (0.0155, L * 0.70), (0.0152, L * 0.80), (0.0142, L - 0.02)],
                   20, stained(C.M("oak", age="dark", scale=4.0), (0.02, 0.016, 0.014), 1.0, 9.0, salt=salt, lo=0.3,
                               hi=0.5), True, jitter=0.05, salt=salt + 1)
    rag = C.M("ash", colour=(0.012, 0.011, 0.010))
    head = C.lathe(name + "_rag", [(0.015, L - 0.16), (0.034, L - 0.145), (0.042, L - 0.10), (0.041, L - 0.05),
                                   (0.030, L - 0.010), (0.0, L + 0.006)], 32, rag, True, jitter=0.10, salt=salt)
    displace(head, 0.005, 0.02, salt, levels=1)
    parts = [stick, char, head]
    # the wrapping: a long strip of rag spiralling round the head, charred
    pts = []
    for j in range(140):
        t = j / 139
        z = L - 0.150 + t * 0.135
        u = (z - (L - 0.16)) / 0.166
        rr = 0.034 + 0.008 * math.sin(math.pi * min(1.0, u * 1.15)) + 0.002
        a = t * 2 * math.pi * 5.5
        pts.append((rr * math.cos(a), rr * math.sin(a), z))
    wr = strip(name + "_wrap", pts, 0.016, 0.003, C.M("dark", colour=(0.018, 0.015, 0.013)),
               up=lambda i, t: (math.cos(t * 2 * math.pi * 5.5), math.sin(t * 2 * math.pi * 5.5), 0))
    displace(wr, 0.0015, 0.015, salt + 3, levels=0)
    parts.append(wr)
    tw = C.M("rope", colour=(0.50, 0.40, 0.25))
    pts = []
    for j in range(260):
        t = j / 259
        a = t * 2 * math.pi * 26
        pts.append((0.0168 * math.cos(a), 0.0168 * math.sin(a), 0.05 + t * 0.12))
    parts.append(wire(name + "_twine", pts, 0.0019, tw, res=2, bevel_res=2))
    g = group(name, parts)
    g.rotation_euler = (0, math.radians(90), 0)
    g.location = (-L / 2, 0, 0.044)
    return group(name + "_laid", [g])


def villagers_quarterstaff(name="Quarterstaff", salt=321):
    """A long straight staff of ash, as tall as a man: a pale smooth grip
    worn by hands in the middle, darker grubby ends, a few dents and nicks.
    Lies along X."""
    L = 1.80
    R = 0.021
    wood = C.M("oak", age="new", scale=3.0)
    worn = stained(wood, (0.16, 0.11, 0.07), 0.7, 3.0, salt=salt, lo=0.42, hi=0.58)
    prof = [(0.0, 0.0), (R * 0.88, 0.002), (R * 0.97, 0.02)]
    for k in range(1, 20):
        z = L * k / 20
        prof.append((R + 0.0008 * math.sin(k * 1.7) - 0.0012 * math.exp(-((z - L / 2) / 0.25) ** 2), z))
    prof += [(R * 0.97, L - 0.02), (R * 0.88, L - 0.002), (0.0, L)]
    st = C.lathe(name + "_staff", prof, 24, worn, True, jitter=0.02, salt=salt)
    for v in st.data.vertices:
        v.co.x += 0.006 * math.sin(math.pi * v.co.z / L)
    displace(st, 0.0007, 0.05, salt, levels=1)
    grip = C.lathe(name + "_grip", [(R - 0.0003, L / 2 - 0.25), (R - 0.0008, L / 2), (R - 0.0003, L / 2 + 0.25)], 24,
                   C.M("oak", age="new", scale=3.0), True)
    for v in grip.data.vertices:
        v.co.x += 0.006 * math.sin(math.pi * v.co.z / L) + 0.0
        n = Vector((v.co.x, v.co.y, 0))
    g = group(name + "_up", [st, grip])
    g.rotation_euler = (0, math.radians(90), 0)
    g.location = (-L / 2, 0, R)
    return group(name, [g])


def steward_seal_stamp(name="SealStamp", salt=331):
    """A brass seal matrix lying on its side, its face turned to the viewer:
    a round face carved with a plain pattern (a raised ring, a ring of beads,
    a six-petalled rosette; no letters), a bell-shaped brass body, a short
    turned dark wooden handle; beside it a dab of red wax pressed with the
    same plain ring."""
    brass = C.M("brass")
    parts = []
    body = C.lathe(name + "_body", [(0.0, 0.0), (0.0195, 0.0), (0.020, 0.004), (0.017, 0.007), (0.010, 0.016),
                                    (0.0072, 0.026), (0.0080, 0.030), (0.0060, 0.032), (0.0, 0.032)], 48, brass, True)
    parts.append(body)
    ring = wire(name + "_facering", _ring_pts((0, 0, -0.0004), 0.0165, 48), 0.0007, brass, cyclic=True)
    parts.append(ring)
    for k in range(18):
        a = 2 * math.pi * k / 18
        bd = C.lathe("%s_bead%d" % (name, k), [(0, 0), (0.0009, 0), (0.0007, -0.0006), (0, -0.0008)], 8, brass, True)
        bd.location = (0.0135 * math.cos(a), 0.0135 * math.sin(a), 0.0)
        parts.append(bd)
    for k in range(6):
        a = 2 * math.pi * k / 6
        pt = _relief("%s_pet%d" % (name, k), [(0.0012 * math.cos(a + 1.2), 0.0012 * math.sin(a + 1.2)),
                                              (0.0085 * math.cos(a - 0.22), 0.0085 * math.sin(a - 0.22)),
                                              (0.0098 * math.cos(a), 0.0098 * math.sin(a)),
                                              (0.0085 * math.cos(a + 0.22), 0.0085 * math.sin(a + 0.22)),
                                              (0.0012 * math.cos(a - 1.2), 0.0012 * math.sin(a - 1.2))], 0.0009, brass)
        pt.rotation_euler = (math.pi, 0, 0)
        parts.append(pt)
    handle = C.lathe(name + "_handle", [(0.0, 0.030), (0.0065, 0.030), (0.0078, 0.035), (0.0062, 0.042),
                                        (0.0056, 0.050), (0.0078, 0.062), (0.0088, 0.072), (0.0078, 0.080),
                                        (0.0050, 0.085), (0.0, 0.086)], 32, C.M("oak", age="dark", scale=6.0), True)
    parts.append(handle)
    st = group(name + "_stamp", parts)
    # lying on its side, the face toward the camera and a little left
    st.rotation_euler = (math.radians(-90), 0, math.radians(-30))
    st.location = (0.0, 0.0, 0.020)
    wax = wax_blob(name + "_wax", 0.016, C.M("wax"), salt)
    wax.scale = (1.0, 1.0, 1.4)
    wax.location = (-0.045, -0.030, 0.0)
    im = wire(name + "_waxring", _ring_pts((-0.045, -0.030, 0.0044), 0.0095, 32), 0.0009,
              C.M("wax", colour=(0.32, 0.02, 0.02)), cyclic=True)
    return group(name, [st, wax, im])


def pewter_cup(name="PewterCup", salt=341):
    """A heavy grey pewter cup: a low foot, a broad body with a slight
    waist, a thickened lip, a wide strap handle; soft shine, a few small
    dents."""
    pw = C.M("pewter")
    prof = [(0.0, 0.006), (0.030, 0.0), (0.032, 0.002), (0.030, 0.008), (0.026, 0.012), (0.034, 0.020),
            (0.040, 0.045), (0.038, 0.075), (0.040, 0.098), (0.0425, 0.103), (0.0405, 0.106), (0.037, 0.104),
            (0.035, 0.075), (0.036, 0.045), (0.030, 0.022), (0.0, 0.020)]
    cup = C.lathe(name + "_body", prof, 64, pw, True, jitter=0.01, salt=salt)
    # dents: push in a few patches on the outside
    r = C.rng(salt)
    for k in range(3):
        a = r.uniform(0, 2 * math.pi)
        zc = r.uniform(0.04, 0.09)
        c = Vector((0.04 * math.cos(a), 0.04 * math.sin(a), zc))
        for v in cup.data.vertices:
            d = (v.co - c).length
            if d < 0.012:
                n = Vector((v.co.x, v.co.y, 0)).normalized()
                v.co -= n * 0.0025 * (1 - d / 0.012) ** 2
    displace(cup, 0.0003, 0.02, salt, levels=1)
    pts = [(0.039, 0.0, 0.092), (0.052, 0.0, 0.098), (0.066, 0.0, 0.088), (0.068, 0.0, 0.062), (0.058, 0.0, 0.040),
           (0.040, 0.0, 0.034)]
    hd = strip(name + "_handle", catmull(pts, 8), 0.016, 0.005, pw, up=(0, 1, 0))
    thumb = C.lathe(name + "_thumb", [(0, 0), (0.006, 0.0), (0.005, 0.004), (0, 0.006)], 16, pw, True)
    thumb.location = (0.054, 0.0, 0.0985)
    return group(name, [cup, hd, thumb])


def pewter_cider_cup(name="CiderCup", salt=341):
    return pewter_cup(name, salt)


def _blade_mesh(name, L=0.76, w0=0.050, t=0.0060, fuller=0.6, mat=None, salt=0):
    """A sword blade along +X from the guard (x = 0) to the point (x = L):
    a flattened lens section with a fuller down the middle of the first
    part, tapering to a rounded point."""
    nx, nr = 70, 20
    rows = []
    bm = bmesh.new()
    for i in range(nx + 1):
        f = i / nx
        x = L * f
        if f < 0.88:
            w = w0 * (1 - 0.38 * f)
        else:
            g = (f - 0.88) / 0.12
            w = w0 * (1 - 0.38 * 0.88) * math.sqrt(max(0.0, 1 - g * g)) + 0.0006
        th = t * (1 - 0.45 * f)
        ring = []
        for k in range(nr):
            a = 2 * math.pi * k / nr
            y = (w / 2) * math.cos(a)
            s = math.sin(a)
            z = (th / 2) * (abs(s) ** 0.8) * (1 if s >= 0 else -1)
            if f < fuller:
                fd = 0.0011 * math.cos(min(1.0, abs(y) / (w * 0.18)) * math.pi / 2) ** 2 * min(1.0, (fuller - f) / 0.06)
                z -= math.copysign(fd, z) if abs(z) > fd else 0.0
            ring.append(bm.verts.new((x, y, z)))
        rows.append(ring)
    for i in range(nx):
        for k in range(nr):
            bm.faces.new((rows[i][k], rows[i][(k + 1) % nr], rows[i + 1][(k + 1) % nr], rows[i + 1][k]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    ob = C.from_bmesh(name, bm, mat, True)
    return ob


def arming_sword(name="ArmingSword", polished=False, salt=351):
    """A plain steel arming sword of the 1300s lying flat: a straight blade
    with a fuller, a straight iron crossguard, a grip bound in leather cord,
    a wheel pommel (or a round one for the polished blade). No engraving.
    The blade along +X; the hilt toward -X."""
    steel = C.M("steel", kind=("polished" if polished else "dull"))
    iron = C.M("iron", kind="forged") if not polished else C.M("steel", kind="polished")
    parts = []
    bl = _blade_mesh(name + "_blade", mat=steel, salt=salt)
    parts.append(bl)
    # crossguard: a straight bar across the blade, ends thickened
    gd = wire(name + "_guard", [(-0.006, -0.095, 0.0), (-0.006, -0.05, 0.0), (-0.006, 0.0, 0.0), (-0.006, 0.05, 0.0),
                                (-0.006, 0.095, 0.0)], 0.0068, iron, taper=[1.15, 0.9, 1.0, 0.9, 1.15], res=8)
    for v in gd.data.vertices:
        v.co.x = -0.006 + (v.co.x + 0.006) * 1.25
    parts.append(gd)
    # grip: a wooden core bound in a spiral of dark leather cord
    lea = C.M("tack", tint=(0.20, 0.10, 0.05))
    core = C.lathe(name + "_core", [(0.0, 0.0), (0.0115, 0.0), (0.0125, 0.045), (0.0110, 0.095), (0.0, 0.095)], 20,
                   lea, True)
    core.rotation_euler = (0, math.radians(-90), 0)
    core.location = (-0.012, 0, 0)
    parts.append(core)
    pts = []
    for j in range(300):
        tt = j / 299
        a = tt * 2 * math.pi * 30
        x = -0.014 - tt * 0.091
        rr = 0.0118 + 0.0012 * math.sin(math.pi * tt)
        pts.append((x, rr * math.cos(a), rr * math.sin(a)))
    parts.append(wire(name + "_cord", pts, 0.0017, lea, res=2, bevel_res=2))
    if polished:
        pm = C.lathe(name + "_pommel", [(0.0, -0.022), (0.012, -0.020), (0.022, -0.010), (0.024, 0.0),
                                        (0.022, 0.010), (0.012, 0.020), (0.0, 0.022)], 32, iron, True)
        pm.location = (-0.128, 0, 0)
    else:
        pm = C.lathe(name + "_pommel", [(0.0, -0.011), (0.022, -0.011), (0.028, -0.008), (0.029, 0.0),
                                        (0.028, 0.008), (0.022, 0.011), (0.0, 0.011)], 40, iron, True)
        boss = C.lathe(name + "_boss", [(0.0, 0.010), (0.014, 0.010), (0.012, 0.014), (0.0, 0.015)], 24, iron, True)
        boss.parent = pm
        pm.location = (-0.135, 0, 0)
    parts.append(pm)
    peen = C.lathe(name + "_peen", [(0.0, 0.0), (0.005, 0.0), (0.004, 0.006), (0.0, 0.0065)], 12, iron, True)
    peen.rotation_euler = (0, math.radians(-90), 0)
    peen.location = (-0.135 - (0.022 if polished else 0.029), 0, 0)
    parts.append(peen)
    g = group(name + "_flat", parts)
    g.location.z = 0.011 if not polished else 0.024
    return group(name, [g])


def _hand_flan(name, R, T, mat, salt):
    """The irregular struck disc of a medallion (as silver_medallion's)."""
    r = C.rng(salt)
    ph = [r.uniform(0, 6.28) for _ in range(4)]
    segs = 96

    def rad(a):
        return R * (1.0 + 0.020 * math.sin(2 * a + ph[0]) + 0.012 * math.sin(3 * a + ph[1])
                    + 0.008 * math.sin(7 * a + ph[2]))
    prof = [(0, 0), (0.97, 0), (1.0, 0.25), (1.0, 0.75), (0.985, 1.0), (0.93, 1.12), (0.86, 1.10),
            (0.82, 0.95), (0.0, 0.95)]
    verts, faces = [], []
    n = len(prof)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        rr = rad(a)
        tw = 1.0 + 0.12 * math.sin(a + ph[3])
        for (pr, pz) in prof:
            verts.append((pr * rr * math.cos(a), pr * rr * math.sin(a), pz * T * tw))
    for i in range(segs):
        j = (i + 1) % segs
        for k in range(n - 1):
            faces.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    c0 = len(verts)
    verts.append((0, 0, 0))
    verts.append((0, 0, 0.95 * T))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((j * n, i * n, c0))
        faces.append((i * n + n - 1, j * n + n - 1, c0 + 1))
    disc = C.mesh_object(name, verts, faces, mat, True)
    displace(disc, 0.0002, 0.004, salt, levels=1)
    return disc, rad


def chess_piece_medallion(name="ChessMedallion", salt=361):
    """The strategist's medallion: a round bronze disc, hand-struck and
    softly worn, a raised border and a ring of pellets, a chess knight in
    low relief in the field (a carved playing piece on its round base, not
    a horse's head portrait), hung by a bent loop on a dark red ribbon that
    lies in a loose loop."""
    br = C.M("bronze", tarnish=0.9)
    R, T = 0.028, 0.0032
    disc, rad = _hand_flan(name + "_disc", R, T, br, salt)
    parts = [disc]
    ft = 0.95 * T
    r = C.rng(salt)
    for k in range(32):
        a = 2 * math.pi * k / 32 + r.uniform(-0.03, 0.03)
        pr = 0.0008 * r.uniform(0.85, 1.15)
        pl = C.lathe("%s_pel%d" % (name, k), [(0, 0), (pr, 0), (pr * 0.8, pr * 0.6), (0, pr * 0.75)], 8, br, True)
        rr = rad(a) * 0.79
        pl.location = (rr * math.cos(a), rr * math.sin(a), ft - 0.0002)
        parts.append(pl)
    sk = R * 0.72
    # the piece in three parts so each stays simple: a stepped base, a
    # collar, and the knight's head and neck (facing right)
    base = [(-0.40, -0.66), (0.40, -0.66), (0.40, -0.56), (0.30, -0.52), (0.30, -0.46), (-0.30, -0.46),
            (-0.30, -0.52), (-0.40, -0.56)]
    collar = [(-0.26, -0.48), (0.26, -0.48), (0.22, -0.36), (-0.22, -0.36)]
    head = [(-0.22, -0.38), (0.16, -0.38), (0.12, -0.22), (0.10, -0.08), (0.22, 0.02), (0.40, 0.10),
            (0.48, 0.18), (0.44, 0.27), (0.30, 0.30), (0.20, 0.38), (0.10, 0.50), (0.04, 0.58), (-0.02, 0.47),
            (-0.12, 0.42), (-0.24, 0.30), (-0.30, 0.10), (-0.30, -0.12), (-0.26, -0.28)]
    for k, ol in enumerate((base, collar, head)):
        rel = _relief("%s_kn%d" % (name, k), [(x * sk, y * sk + 0.0018) for (x, y) in ol], 0.0019 if k == 2 else 0.0016,
                      br, salt + k)
        rel.location.z = ft - 0.0003
        parts.append(rel)
    # mane: a few short cut grooves down the back of the neck, dark
    for k in range(4):
        y = (0.30 - k * 0.12) * sk + 0.0018
        x = (-0.22 + 0.02 * k) * sk
        parts.append(wire("%s_mane%d" % (name, k), [(x - 0.0012, y - 0.0012, ft + 0.0016), (x + 0.0016, y + 0.0004,
                                                                                               ft + 0.0016)],
                          0.00045, C.M("bronze", tarnish=1.6), smooth=False))
    top = rad(math.pi / 2)
    lug = C.box_mesh(name + "_lug", (0.006, 0.005, 0.0026), (0, top + 0.0012, T * 0.5), br)
    C.add_mod(lug, "BEVEL", width=0.0012, segments=3, limit_method="NONE")
    C.apply_all(lug)
    parts.append(lug)
    lp = [(0.0045 * math.cos(a), top + 0.0052 + 0.0047 * math.sin(a), T * 0.5)
          for a in [math.radians(-80 + j * 340 / 15) for j in range(16)]]
    parts.append(wire(name + "_loop", lp, 0.0011, br))
    rib = C.M("ribbon", colour=(0.09, 0.006, 0.008))
    ly = top + 0.0060
    pts = [(-0.010, ly + 0.003, 0.0026), (0.0, ly, T * 0.5 + 0.0012), (0.010, ly + 0.003, 0.0026),
           (0.026, ly + 0.020, 0.0008), (0.036, ly + 0.048, 0.0008), (0.030, ly + 0.078, 0.0008),
           (0.008, ly + 0.094, 0.0008), (-0.020, ly + 0.088, 0.0008), (-0.038, ly + 0.064, 0.0008),
           (-0.036, ly + 0.034, 0.0008), (-0.024, ly + 0.014, 0.0012), (-0.010, ly + 0.003, 0.0026)]
    parts.append(strip(name + "_ribbon", catmull(pts, 8), 0.008, 0.0006, rib, up=(0, 0, 1)))
    return group(name, parts)


def _rainbow_mat():
    """A faint fan of spectral light on the ground (the prism's split light):
    emissive colours fading to nothing at the edges."""
    key = ("_rainbow",)
    if key in C._MATS:
        return C._MATS[key]
    m = bpy.data.materials.new("rainbow")
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    uv = nt.nodes.new("ShaderNodeUVMap")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs[0], sep.inputs[0])
    rp = nt.nodes.new("ShaderNodeValToRGB")
    els = rp.color_ramp.elements
    els[0].position, els[0].color = 0.0, (0.5, 0.0, 0.6, 1)
    els[1].position, els[1].color = 1.0, (0.9, 0.0, 0.0, 1)
    for pos, col in ((0.2, (0.1, 0.1, 1.0, 1)), (0.4, (0.0, 0.8, 0.3, 1)), (0.6, (0.9, 0.9, 0.0, 1)),
                     (0.8, (1.0, 0.4, 0.0, 1))):
        e = rp.color_ramp.elements.new(pos)
        e.color = col
    nt.links.new(sep.outputs["X"], rp.inputs[0])
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = 1.6
    nt.links.new(rp.outputs[0], em.inputs["Color"])
    # alpha: fades across the fan edges and along its length
    ex = nt.nodes.new("ShaderNodeMath")
    ex.operation = "SINE"
    mx = nt.nodes.new("ShaderNodeMath")
    mx.operation = "MULTIPLY"
    mx.inputs[1].default_value = math.pi
    nt.links.new(sep.outputs["X"], mx.inputs[0])
    nt.links.new(mx.outputs[0], ex.inputs[0])
    ey = nt.nodes.new("ShaderNodeMath")
    ey.operation = "SINE"
    my = nt.nodes.new("ShaderNodeMath")
    my.operation = "MULTIPLY"
    my.inputs[1].default_value = math.pi
    nt.links.new(sep.outputs["Y"], my.inputs[0])
    nt.links.new(my.outputs[0], ey.inputs[0])
    a = nt.nodes.new("ShaderNodeMath")
    a.operation = "MULTIPLY"
    nt.links.new(ex.outputs[0], a.inputs[0])
    nt.links.new(ey.outputs[0], a.inputs[1])
    a2 = nt.nodes.new("ShaderNodeMath")
    a2.operation = "MULTIPLY"
    a2.inputs[1].default_value = 0.55
    nt.links.new(a.outputs[0], a2.inputs[0])
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    ms = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(a2.outputs[0], ms.inputs["Fac"])
    nt.links.new(tr.outputs[0], ms.inputs[1])
    nt.links.new(em.outputs[0], ms.inputs[2])
    nt.links.new(ms.outputs[0], out.inputs["Surface"])
    C._MATS[key] = m
    return m


def crystal_prism_medallion(name="PrismMedallion", salt=371):
    """A triangular prism of clear rock crystal set in a thin silver frame
    (a triangle of wire at each end, wires down the edges, a loop on top),
    on a fine dark chain lying in a short loose loop; a soft fan of split
    colours on the ground beside it where the light passes through."""
    ag = C.M("silver", tarnish=0.4)
    cry = C.M("crystal")
    parts = []
    L, s = 0.056, 0.030
    tri = [(0.0, s * 0.577), (-s / 2, -s * 0.289), (s / 2, -s * 0.289)]
    bm = bmesh.new()
    ends = []
    for x in (-L / 2, L / 2):
        ends.append([bm.verts.new((x, a, b + s * 0.289)) for (a, b) in tri])
    for k in range(3):
        bm.faces.new((ends[0][k], ends[0][(k + 1) % 3], ends[1][(k + 1) % 3], ends[1][k]))
    bm.faces.new(ends[0][::-1])
    bm.faces.new(ends[1])
    pr = C.from_bmesh(name + "_prism", bm, cry)
    C.add_mod(pr, "BEVEL", width=0.0006, segments=2, limit_method="NONE")
    C.apply_all(pr)
    parts.append(pr)
    for x in (-L / 2 - 0.0008, L / 2 + 0.0008):
        pts = [(x, a * 1.06, b * 1.06 + s * 0.289) for (a, b) in tri]
        parts.append(wire("%s_frame%d" % (name, int(x > 0)), pts, 0.0011, ag, cyclic=True, smooth=False))
    for k in range(3):
        a, b = tri[k]
        parts.append(wire("%s_edge%d" % (name, k), [(-L / 2, a * 1.04, b * 1.04 + s * 0.289),
                                                     (L / 2, a * 1.04, b * 1.04 + s * 0.289)], 0.0007, ag))
    topz = s * 0.866 + 0.0010
    lp = [(0.0, 0.0050 * math.cos(a), topz + 0.0050 + 0.0050 * math.sin(a)) for a in
          [math.radians(-80 + j * 340 / 15) for j in range(16)]]
    parts.append(wire(name + "_loop", lp, 0.0011, ag))
    ch = C.M("iron", kind="forged")
    path = catmull([Vector((0.0, 0.0, topz + 0.010)), Vector((0.0, 0.012, topz * 0.6)), Vector((0.004, 0.030, 0.0010)),
                    Vector((0.020, 0.050, 0.0010)), Vector((0.045, 0.055, 0.0010)), Vector((0.060, 0.040, 0.0010)),
                    Vector((0.062, 0.018, 0.0010))], 12)
    Ls = [0.0]
    for i in range(1, len(path)):
        Ls.append(Ls[-1] + (path[i] - path[i - 1]).length)
    step = 0.0036
    d, k, i = 0.0, 0, 0
    while d < Ls[-1]:
        while i < len(Ls) - 2 and Ls[i + 1] < d:
            i += 1
        f = (d - Ls[i]) / max(1e-9, Ls[i + 1] - Ls[i])
        p = path[i].lerp(path[i + 1], f)
        tng = (path[i + 1] - path[i]).normalized()
        q = tng.to_track_quat("X", "Z")
        link_pts = [(0.0024 * math.cos(a), 0.0, 0.0014 * math.sin(a)) if k % 2 else
                    (0.0024 * math.cos(a), 0.0014 * math.sin(a), 0.0) for a in [j / 12 * 2 * math.pi for j in range(12)]]
        lk = wire("%s_link%d" % (name, k), link_pts, 0.00045, ch, cyclic=True, res=2, bevel_res=2)
        lk.rotation_euler = q.to_euler()
        lk.location = p + Vector((0, 0, 0.00045 if k % 2 == 0 else 0.0012))
        parts.append(lk)
        d += step
        k += 1

    def fan(x, y):
        a = math.radians(-75 + (x + 0.5) * 40)
        rr = 0.018 + (y + 0.5) * 0.07
        return (rr * math.cos(a), rr * math.sin(a), 0.0004)
    fo = sheet(name + "_light", 1.0, 1.0, 24, 12, _rainbow_mat(), fan)
    fo.visible_shadow = False
    parts.append(fo)
    return group(name, parts)


def polished_breastplate(name="Breastplate", salt=381):
    """A single bright steel breastplate standing on its lower edge: a
    rounded, globular front swelling at the chest, a soft ridge down the
    middle, a deep neck opening and cut-away arm holes with rolled edges,
    the waist flaring a little; leather straps hanging from the shoulders
    and at the waist; inside, dull dark metal with a darker patch."""
    steel = C.M("steel", kind="polished")
    inner = stained(C.M("steel", kind="dull"), (0.05, 0.045, 0.04), 0.9, 5.0, salt=salt, lo=0.48, hi=0.6)
    W, H = 0.34, 0.40

    def fn(u, v):
        u2 = u / (W / 2)
        vv = v / H + 0.5
        top = 1.0 - 0.26 * math.exp(-(u2 / 0.30) ** 2) - 0.34 * max(0.0, (abs(u2) - 0.55) / 0.45) ** 1.2
        bot = 0.02 * u2 * u2
        f = bot + (top - bot) * vv
        z = f * H
        # plan section: a shallow arc that deepens at the chest
        width = 0.155 * (1.0 + 0.10 * math.sin(math.pi * min(1.0, f)) - 0.12 * max(0.0, f - 0.65) / 0.35
                         + 0.06 * max(0.0, 0.15 - f) / 0.15)
        phi = u2 * math.radians(62)
        x = width * math.sin(phi) / math.sin(math.radians(62))
        depth = 0.075 + 0.055 * math.sin(math.pi * min(1.0, f * 1.1))
        y = -depth * math.cos(phi) ** 1.3
        y -= 0.006 * math.exp(-(u2 / 0.08) ** 2) * math.sin(math.pi * min(1.0, f))
        y += 0.05 * f * f
        return (x, y + 0.10, z)
    sh = sheet(name + "_plate", W, H, 72, 64, steel, fn)
    sh.data.materials.append(inner)
    me = sh.data
    avg = sum((p.normal.y for p in me.polygons), 0.0)
    if avg > 0:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
    C.add_mod(sh, "SOLIDIFY", thickness=0.003, offset=-1.0, material_offset=1, use_rim=True)
    C.subsurf(sh, 1)
    C.apply_all(sh)
    parts = [sh]
    for k, (u0, u1, side) in enumerate(((-0.55, 0.55, "top"), (-1.0, -0.55, "top"), (0.55, 1.0, "top"),
                                        (-1.0, 1.0, "bot"))):
        pts = []
        for j in range(41):
            u = (u0 + (u1 - u0) * j / 40) * (W / 2)
            p = fn(u, H / 2 if side == "top" else -H / 2)
            pts.append((p[0], p[1], p[2] + (0.0015 if side == "top" else -0.0005)))
        parts.append(wire("%s_roll%d" % (name, k), pts, 0.0035, steel))
    lea = C.M("tack", tint=(0.28, 0.16, 0.08))
    for sx in (-1, 1):
        u = sx * 0.55 * (W / 2)
        p = Vector(fn(u, H / 2))
        pts = [p + Vector((0, 0.003, -0.012)), p + Vector((0, 0.02, 0.016)), p + Vector((sx * 0.006, 0.06, 0.012)),
               p + Vector((sx * 0.012, 0.085, -0.05)), p + Vector((sx * 0.016, 0.095, -0.16)),
               Vector((p.x + sx * 0.02, p.y + 0.13, 0.003))]
        parts.append(strip("%s_sh%d" % (name, sx), catmull(pts, 6), 0.022, 0.004, lea, up=lambda i, t: (1, 0, 0)))
        q = Vector(fn(sx * 0.99 * (W / 2), -H / 2 + 0.07))
        pts = [q + Vector((0, 0.002, 0)), q + Vector((sx * 0.02, 0.025, -0.01)), q + Vector((sx * 0.035, 0.05, -0.045)),
               Vector((q.x + sx * 0.05, q.y + 0.08, 0.003))]
        parts.append(strip("%s_w%d" % (name, sx), catmull(pts, 6), 0.022, 0.004, lea, up=lambda i, t: (0, 0, 1)))
    g = group(name, parts)
    g.rotation_euler = (math.radians(-5), 0, 0)
    g.location.z = 0.004
    return g


def silver_scales(name="SilverScales", salt=391):
    """A small pair of polished silver balance scales: a round foot, a slim
    turned column, a beam across the top with a pointer standing straight
    up, two shallow pans hung on three fine chains each, perfectly level."""
    ag = C.M("silver", tarnish=0.3)
    parts = []
    foot = C.lathe(name + "_foot", [(0.0, 0.0), (0.055, 0.0), (0.056, 0.004), (0.050, 0.010), (0.030, 0.016),
                                    (0.012, 0.022), (0.0, 0.022)], 64, ag, True)
    col = C.lathe(name + "_col", [(0.0, 0.020), (0.010, 0.020), (0.008, 0.030), (0.0055, 0.06), (0.0045, 0.20),
                                  (0.007, 0.205), (0.0045, 0.212), (0.0045, 0.235), (0.0, 0.236)], 32, ag, True)
    parts += [foot, col]
    by = 0.238
    beam = wire(name + "_beam", [(-0.115, 0, by), (-0.06, 0, by + 0.002), (0.0, 0, by + 0.003), (0.06, 0, by + 0.002),
                                 (0.115, 0, by)], 0.0028, ag, taper=[0.7, 0.9, 1.2, 0.9, 0.7])
    parts.append(beam)
    piv = C.lathe(name + "_pivot", [(0.0, -0.006), (0.0065, -0.006), (0.0065, 0.006), (0.0, 0.006)], 24, ag, True)
    piv.rotation_euler = (math.radians(90), 0, 0)
    piv.location = (0, 0, by + 0.003)
    parts.append(piv)
    parts.append(wire(name + "_pointer", [(0, 0, by + 0.005), (0, 0, by + 0.045)], 0.0015, ag,
                      taper=[1.0, 0.3], smooth=False))
    for sx in (-1, 1):
        ex = sx * 0.112
        parts.append(C.lathe("%s_end%d" % (name, sx), [(0, -0.004), (0.004, -0.003), (0.0045, 0.0), (0.004, 0.003),
                                                       (0, 0.004)], 16, ag, True))
        parts[-1].location = (ex, 0, by)
        pz = 0.070
        pan = C.lathe("%s_pan%d" % (name, sx), [(0.0, 0.0), (0.030, 0.002), (0.043, 0.009), (0.046, 0.013),
                                               (0.044, 0.0135), (0.041, 0.010), (0.029, 0.0035), (0.0, 0.0015)], 48,
                      ag, True)
        pan.location = (ex, 0, pz)
        parts.append(pan)
        for k in range(3):
            a = 2 * math.pi * k / 3 + 0.5
            p0 = Vector((ex, 0, by - 0.004))
            p1 = Vector((ex + 0.043 * math.cos(a), 0.043 * math.sin(a), pz + 0.012))
            parts.append(wire("%s_ch%d%d" % (name, sx, k), [p0, p1], 0.00065, ag, smooth=False, bevel_res=2))
    return group(name, parts)


def forge_tongs(name="ForgeTongs", salt=401):
    """A pair of long black iron blacksmith's tongs lying flat: two arms
    riveted where they cross, long reins for the hands that spread apart
    at the ends, short heavy flat jaws closing on each other, bent a little
    at the joint; soot-stained and hammer-marked."""
    iron = stained(C.M("iron", kind="forged"), (0.012, 0.011, 0.010), 0.9, 8.0, salt=salt, lo=0.40, hi=0.55)
    parts = []
    for k, sy in enumerate((1, -1)):
        z = 0.0068 + 0.0085 * k
        pts = [(-0.38, sy * 0.042, z), (-0.28, sy * 0.030, z), (-0.15, sy * 0.016, z), (-0.05, sy * 0.006, z),
               (0.0, 0.0, z), (0.030, -sy * 0.010, z), (0.055, -sy * 0.016, z), (0.070, -sy * 0.010, z)]
        arm = wire("%s_arm%d" % (name, k), pts, 0.0068, iron, taper=[0.65, 0.75, 0.9, 1.15, 1.5, 1.4, 1.2, 1.1],
                   res=8, bevel_res=4)
        for v in arm.data.vertices:
            v.co.z = z + (v.co.z - z) * 0.6
        displace(arm, 0.0006, 0.02, salt + k, levels=0)
        parts.append(arm)
        # jaw: a heavy flat bit bent in to meet the other
        jw = strip("%s_jaw%d" % (name, k), catmull([(0.066, -sy * 0.011, z), (0.085, -sy * 0.006, z),
                                                     (0.112, -sy * 0.0042, z), (0.128, -sy * 0.0042, z)], 6),
                   0.012, 0.009, iron, up=(0, 0, 1))
        parts.append(jw)
        # a ring end on each rein
        parts.append(wire("%s_ringend%d" % (name, k), _ring_pts((-0.388, sy * 0.044, z), 0.009, 16), 0.0035, iron,
                          cyclic=True))
    rv = C.lathe(name + "_rivet", [(0, 0), (0.010, 0), (0.010, 0.0255), (0.0085, 0.028), (0, 0.0288)], 20, iron, True)
    parts.append(rv)
    return group(name, parts)


def signal_lantern(name="SignalLantern", salt=411):
    """A small square iron lantern: a base tray, four corner posts, panes
    of thin scraped horn glowing amber from the candle stub burning inside,
    a hinged door on the front, a pierced pyramid roof with a ring handle;
    sooty and lightly rusted."""
    iron = C.M("iron", kind="rusted")
    sooty = stained(C.M("iron", kind="forged"), (0.02, 0.018, 0.016), 0.9, 6.0, salt=salt, lo=0.4, hi=0.55)
    horn = C.M("horn")
    S, Hh = 0.085, 0.15
    parts = []
    base = C.box_mesh(name + "_base", (S + 0.012, S + 0.012, 0.012), (0, 0, 0.006), sooty)
    C.add_mod(base, "BEVEL", width=0.002, segments=2, limit_method="NONE")
    C.apply_all(base)
    parts.append(base)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = C.box_mesh("%s_post%d%d" % (name, sx, sy), (0.007, 0.007, Hh), (sx * S / 2, sy * S / 2, 0.012 + Hh / 2),
                           iron)
            C.add_mod(p, "BEVEL", width=0.0015, segments=2, limit_method="NONE")
            C.apply_all(p)
            parts.append(p)
    for k, (cx, cy, rz) in enumerate(((0, -S / 2, 0), (0, S / 2, 0), (-S / 2, 0, math.pi / 2), (S / 2, 0, math.pi / 2))):
        pn = C.box_mesh("%s_pane%d" % (name, k), (S - 0.004, 0.0012, Hh - 0.010), (0, 0, 0), horn)
        pn.location = (cx, cy, 0.012 + Hh / 2)
        pn.rotation_euler = (0, 0, rz)
        parts.append(pn)
        bar = C.box_mesh("%s_bar%d" % (name, k), (S, 0.004, 0.005), (0, 0, 0), iron)
        bar.location = (cx * 1.04, cy * 1.04, 0.012 + Hh * 0.5)
        bar.rotation_euler = (0, 0, rz)
        parts.append(bar)
    top = C.box_mesh(name + "_rimtop", (S + 0.012, S + 0.012, 0.008), (0, 0, 0.012 + Hh + 0.004), sooty)
    parts.append(top)
    fr = wire(name + "_door", [(-S / 2 + 0.005, -S / 2 - 0.0035, 0.018), (S / 2 - 0.005, -S / 2 - 0.0035, 0.018),
                               (S / 2 - 0.005, -S / 2 - 0.0035, Hh + 0.004), (-S / 2 + 0.005, -S / 2 - 0.0035, Hh + 0.004)],
              0.0022, iron, cyclic=True, smooth=False)
    parts.append(fr)
    for z in (0.04, Hh - 0.02):
        hg = C.lathe("%s_hinge%d" % (name, int(z * 100)), [(0, 0), (0.003, 0), (0.003, 0.012), (0, 0.012)], 10, iron)
        hg.location = (-S / 2 + 0.002, -S / 2 - 0.0035, z)
        parts.append(hg)
    latch = C.box_mesh(name + "_latch", (0.012, 0.004, 0.006), (S / 2 - 0.004, -S / 2 - 0.006, Hh * 0.55), iron)
    parts.append(latch)
    rz0 = 0.012 + Hh + 0.008
    bm = bmesh.new()
    a = S / 2 + 0.008
    vs = [bm.verts.new((x, y, rz0)) for (x, y) in ((-a, -a), (a, -a), (a, a), (-a, a))]
    tp = bm.verts.new((0, 0, rz0 + 0.050))
    for k in range(4):
        bm.faces.new((vs[k], vs[(k + 1) % 4], tp))
    roof = C.from_bmesh(name + "_roof", bm, sooty)
    C.add_mod(roof, "SOLIDIFY", thickness=0.002, offset=-1.0)
    C.apply_all(roof)
    parts.append(roof)
    for k in range(4):
        ang = k * math.pi / 2
        for j in range(3):
            off = (j - 1) * 0.013
            t = 0.45
            hx = math.sin(ang) * a * t + math.cos(ang) * off * (1 - 0.0)
            hy = -math.cos(ang) * a * t + math.sin(ang) * off
            hz = rz0 + 0.050 * (1 - t) + 0.0012
            hole = C.lathe("%s_vent%d%d" % (name, k, j), [(0, 0), (0.0028, 0), (0.0028, 0.0010), (0, 0.0010)], 10,
                           C.M("dark"), True)
            n = Vector((math.sin(ang) * 0.050, -math.cos(ang) * 0.050, a)).normalized()
            hole.location = (hx, hy, hz)
            hole.rotation_euler = n.to_track_quat("Z", "Y").to_euler()
            parts.append(hole)
    rng_ = wire(name + "_ring", _ring_pts((0, 0, rz0 + 0.050 + 0.018), 0.018, 32, axis="y"), 0.0028, iron, cyclic=True)
    parts.append(rng_)
    cd = C.lathe(name + "_candle", [(0.0, 0.012), (0.013, 0.012), (0.0135, 0.050), (0.011, 0.055), (0.004, 0.053),
                                    (0.0, 0.054)], 24, C.M("beeswax"), True, jitter=0.05, salt=salt)
    pk = C.lathe(name + "_pricket", [(0.0, 0.012), (0.018, 0.012), (0.018, 0.016), (0.0, 0.016)], 24, iron)
    wk = wire(name + "_wick", [(0, 0, 0.053), (0.0005, 0, 0.060), (0.0015, 0.0005, 0.063)], 0.0007, C.M("dark"))
    parts += [cd, pk, wk]
    fl = C.flame_mesh(name + "_flame", (0.0012, 0.0, 0.058), height=0.028, width=0.0065, strength=22.0)
    parts.append(fl)
    li = C.fire_light(name + "_light", (0.0, 0.0, 0.075), energy=2.5, radius=0.006)
    li.parent = None
    parts.append(li)
    return group(name, parts)

# ==========================================================================
# REDO after the batch 2 review (2026-12-11). These replace the earlier
# builders of the same name; the props script picks them up by name.
# ==========================================================================
def wax_schedule_tablet(name="WaxTablet", salt=131):
    """A wooden two-leaf writing tablet (a diptych) lying open: two oak
    leaves side by side, joined at the spine by leather thongs, each a frame
    round a recess of dark wax. The wax carries only faint scratched
    horizontal guide lines and a few short illegible strokes; no grid, no
    ticks, no letters or symbols. A bone stylus lies beside it, its point
    toward the tablet and a flat smoothing end. Lies on z = 0."""
    W, D, T = 0.105, 0.135, 0.011
    oak = C.M("oak", age="worn", scale=3.0)
    wax = C.M("wax", colour=(0.04, 0.032, 0.02))
    scratch = C.M("beeswax", colour=(0.30, 0.24, 0.13))
    r = C.rng(salt)
    parts = []
    fr = 0.012
    for s in (-1, 1):
        cx = s * (W / 2 + 0.002)
        lp = []
        lp.append(C.box_mesh("%s_base%d" % (name, s), (W, D, T * 0.45), (cx, 0, T * 0.225), oak))
        for k, (sx, sy, ox, oy) in enumerate(((W, fr, 0, -D / 2 + fr / 2), (W, fr, 0, D / 2 - fr / 2),
                                              (fr, D - 2 * fr, -W / 2 + fr / 2, 0), (fr, D - 2 * fr, W / 2 - fr / 2, 0))):
            lp.append(C.box_mesh("%s_fr%d_%d" % (name, s, k), (sx, sy, T), (cx + ox, oy, T / 2), oak))
        for k, p in enumerate(lp):
            C.add_mod(p, "BEVEL", width=0.0012, segments=2, limit_method="NONE")
            C.apply_all(p)
            displace(p, 0.0003, 0.02, salt + k + (10 if s > 0 else 0), levels=0)
        parts += lp
        wz = T * 0.80
        parts.append(C.box_mesh("%s_wax%d" % (name, s), (W - 2 * fr + 0.001, D - 2 * fr + 0.001, wz - T * 0.45),
                                (cx, 0, (wz + T * 0.45) / 2), wax))
        x0, x1 = cx - W / 2 + fr + 0.005, cx + W / 2 - fr - 0.005
        y0, y1 = -D / 2 + fr + 0.008, D / 2 - fr - 0.008
        # faint ruled guide lines
        n = 8
        for j in range(n):
            y = y0 + (y1 - y0) * j / (n - 1)
            pts = [(x0 + (x1 - x0) * t, y + r.uniform(-0.0002, 0.0002), wz + 0.00006) for t in (0.0, 0.5, 1.0)]
            parts.append(strip("%s_rule%d_%d" % (name, s, j), pts, 0.00035, 0.00005, scratch, up=(0, 0, 1), smooth=False))
        # a few short wandering strokes on some lines: marks, not letters
        for j in range(n - 1):
            if r.random() < (0.75 if s < 0 else 0.35):
                y = y0 + (y1 - y0) * (j + 0.5) / (n - 1)
                xa = x0 + r.uniform(0.0, 0.01)
                xb = xa + r.uniform(0.015, x1 - xa - 0.004)
                m = 10
                pts = [(xa + (xb - xa) * i / m, y + 0.0018 * math.sin(i * r.uniform(1.6, 2.6)) + r.uniform(-0.0006, 0.0006),
                        wz + 0.00008) for i in range(m + 1)]
                parts.append(strip("%s_mark%d_%d" % (name, s, j), pts, 0.0005, 0.00006, scratch, up=(0, 0, 1)))
    # the leather thongs at the spine
    for y in (-D / 3, D / 3):
        parts.append(wire("%s_thong%d" % (name, int(y * 1000)), [(-0.006, y, T * 0.5), (0.0, y, T + 0.001), (0.006, y, T * 0.5)],
                          0.0012, C.M("tack", tint=(0.30, 0.17, 0.09))))
    # the bone stylus
    bone = C.M("bone")
    st = C.lathe(name + "_stylus", [(0, 0), (0.0008, 0.002), (0.0022, 0.012), (0.0026, 0.10), (0.0045, 0.104), (0.0045, 0.110),
                                    (0, 0.111)], 16, bone, True)
    st.rotation_euler = (math.radians(-90), 0, math.radians(8))
    st.location = (W + 0.012, -D / 2 + 0.004, 0.0028)
    parts.append(st)
    return group(name, parts)


def winners_ribbon(name="WinnersRibbon", salt=261):
    """A victor's token of the period: a long favour of dyed silk (deep
    blue), slightly creased, lying in a loose S on the ground, tied in a
    simple knot round the stem of a short sprig of laurel; one end frayed
    into loose threads, the other cut on a slant with a small tassel. No
    rosette, no medal."""
    silk = C.M("ribbon", colour=(0.012, 0.03, 0.17))
    r = C.rng(salt)
    W = 0.034
    # the favour's path: from the knot out in an S
    path = [(0.0, 0.0), (0.06, 0.02), (0.13, 0.055), (0.19, 0.04), (0.23, -0.01), (0.22, -0.07), (0.17, -0.11), (0.10, -0.12),
            (0.05, -0.15), (0.04, -0.20)]
    P = catmull([Vector((x, y, 0)) for x, y in path], 10)
    parts = []
    # build the ribbon as a strip that lies on the ground with soft creases
    crease = [(P[i].x, P[i].y, 0.0012 + 0.004 * max(0.0, math.sin(i * 0.55 + 1.0)) ** 3) for i in range(len(P))]
    tw = [0.35 * math.sin(i * 0.31) * max(0.0, math.sin(i * 0.17)) for i in range(len(P))]
    parts.append(strip(name + "_silk", crease, W, 0.0008, silk, up=(0, 0, 1), twist=tw))
    # the second tail from the knot, shorter, lying the other way
    tail = [(0.0, 0.0), (-0.04, 0.02), (-0.09, 0.015), (-0.13, 0.04)]
    T2 = [Vector((x, y, 0)) for x, y in tail]
    T2 = catmull(T2, 10)
    parts.append(strip(name + "_tail", [(p.x, p.y, 0.0012 + 0.002 * max(0.0, math.sin(i * 0.7)) ** 3) for i, p in enumerate(T2)],
                       W * 0.95, 0.0008, silk, up=(0, 0, 1)))
    # frayed end on the long tail
    end, d = P[-1], (P[-1] - P[-2]).normalized()
    side = Vector((-d.y, d.x, 0))
    fr = []
    for k in range(70):
        o = side * r.uniform(-W / 2, W / 2)
        ln = r.uniform(0.006, 0.022)
        a = end + o
        b = a + d * ln + side * r.uniform(-0.003, 0.003)
        fr.append([(a.x, a.y, 0.0012), ((a.x + b.x) / 2, (a.y + b.y) / 2, 0.0014), (b.x, b.y, 0.0010)])
    import kit_dressing as KD
    parts.append(KD.strands(name + "_fray", fr, 0.00028, silk))
    # a small tassel on the slanted short end
    e2 = T2[-1]
    tas = []
    for k in range(50):
        a = r.uniform(0, 2 * math.pi)
        tas.append([(e2.x, e2.y, 0.004), (e2.x - 0.028 + r.uniform(-0.004, 0.004), e2.y + 0.012 * math.cos(a), 0.0012 + 0.003 * max(0, math.sin(a)))])
    parts.append(KD.strands(name + "_tassel", tas, 0.00035, silk))
    parts.append(C.lathe(name + "_tasselhead", [(0, 0), (0.004, 0.0), (0.0045, 0.006), (0, 0.007)], 16, silk))
    parts[-1].rotation_euler = (0, math.radians(90), 0)
    parts[-1].location = (e2.x - 0.004, e2.y, 0.004)
    # the knot: a few wraps of silk round the sprig's stem
    for k in range(3):
        parts.append(wire("%s_wrap%d" % (name, k), [(-0.005 + 0.006 * k + 0.004 * math.cos(t) * 0.3, 0.012 + 0.016 * math.cos(t), 0.008 + 0.008 * math.sin(t))
                                                    for t in [j / 16 * 2 * math.pi for j in range(16)]], 0.0055, silk, cyclic=True))
    # the laurel sprig: a stem through the knot with pairs of leaves
    leaf_m = C.M("herb", colour=(0.10, 0.17, 0.06))
    stem = [(-0.03, 0.06, 0.004), (-0.005, 0.01, 0.006), (0.02, -0.05, 0.004), (0.035, -0.09, 0.003)]
    parts.append(wire(name + "_stem", stem, 0.0015, C.M("bark", colour=(0.25, 0.20, 0.12))))
    sp = catmull([Vector(p) for p in stem], 6)
    for k in range(9):
        i = 2 + k * (len(sp) - 4) // 9
        p, d = sp[i], (sp[i + 1] - sp[i]).normalized()
        for s in (-1, 1):
            n = Vector((-d.y, d.x, 0)) * s
            L = 0.032 - 0.0015 * abs(k - 4)

            def lf(x, y, L=L):
                t = (x + L / 2) / L
                return (x, y * math.sin(math.pi * min(1.0, t * 1.05)), 0.0015 * math.sin(math.pi * t) + 0.003 * (y / 0.006) ** 2)
            leaf = sheet("%s_leaf%d_%d" % (name, k, s), L, 0.012, 10, 4, leaf_m, lf, thick=0.0004)
            ang = math.atan2((d * 0.4 + n).y, (d * 0.4 + n).x)
            leaf.rotation_euler = (math.radians(r.uniform(-12, 12)), 0, ang)
            leaf.location = p + (d * 0.4 + n).normalized() * (L / 2) + Vector((0, 0, 0.004))
            parts.append(leaf)
    return group(name, parts)


def polished_breastplate(name="Breastplate", salt=381):
    """A single polished steel breastplate of the rounded, globose form of
    the 1340s, standing upright facing -Y: a deep swelling chest with a
    clear central ridge, the neck opening scooped at the top, the arm
    openings scooped at the sides, every edge rolled into a little tube;
    two leather shoulder straps rising from the top corners with plain iron
    buckles. Bright polished steel."""
    st = C.M("steel", kind="polished")
    nu, nv = 48, 40
    H = 0.42

    def wid(v):
        # half-width: waist 0.16, broadest at the chest, scooped for the arms
        base = 0.125 + 0.075 * math.sin(math.pi * min(1.0, v / 0.7) * 0.5)
        arm = 0.07 * max(0.0, (v - 0.62) / 0.38) ** 1.4
        return base - arm

    def ztop(u):
        return H - 0.075 * max(0.0, 1 - (u / 0.55) ** 2)

    def pt(u, v):
        w = wid(v)
        x = u * w
        zb = 0.05 * u * u                      # the waist edge rises toward the sides
        z = zb + v * (ztop(u) - zb)
        zz = z / H
        cs = max(0.0, math.cos(0.5 * math.pi * min(1.0, abs(x) / 0.205)))
        swell = 0.15 * cs ** 0.75 * (0.55 + 0.45 * math.sin(math.pi * min(1.0, 0.15 + zz * 0.95)))
        ridge = 0.022 * max(0.0, 1 - abs(u) * 5.0) ** 2 * (0.25 + 0.75 * zz)
        flare = 0.012 * max(0.0, 0.12 - zz) / 0.12
        return (x, -(swell + ridge + flare) + 0.06, z)
    bm = bmesh.new()
    vs = [[bm.verts.new(pt(-1 + 2 * i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    plate = C.from_bmesh(name + "_plate", bm, st, smooth=True)
    C.add_mod(plate, "SOLIDIFY", thickness=0.0025, offset=1.0)
    C.subsurf(plate, 1)
    parts = [plate]
    # rolled edges: tubes along the boundary
    edges = {
        "neck": [pt(-1 + 2 * i / nu, 1.0) for i in range(nu + 1)],
        "armL": [pt(-1.0, j / nv) for j in range(int(nv * 0.55), nv + 1)],
        "armR": [pt(1.0, j / nv) for j in range(int(nv * 0.55), nv + 1)],
        "waist": [pt(-1 + 2 * i / nu, 0.0) for i in range(nu + 1)],
    }
    for k, pts in edges.items():
        parts.append(wire("%s_roll_%s" % (name, k), [(x, y + 0.002, z) for (x, y, z) in pts], 0.0042, st))
    # leather straps from the top corners, rising and falling back over the shoulders
    lea = C.M("tack", tint=(0.40, 0.22, 0.11))
    iron = C.M("iron", kind="forged")
    for s in (-1, 1):
        x0, y0, z0 = pt(s * 0.92, 1.0)
        sp = [(x0, y0 + 0.006, z0 - 0.03), (x0, y0 + 0.014, z0 + 0.012), (x0 * 1.01, y0 + 0.035, z0 + 0.016),
              (x0 * 1.02, y0 + 0.06, z0 - 0.03), (x0 * 1.03, y0 + 0.07, z0 - 0.17)]
        parts.append(strip("%s_strap%d" % (name, s), sp, 0.024, 0.003, lea, up=(1, 0, 0)))
        bk = buckle("%s_buckle%d" % (name, s), w=0.03, h=0.034, r=0.0024, mat=iron)
        bk.location = (x0, y0 - 0.002, z0 - 0.045)
        parts.append(bk)
        for kk in range(2):
            rv = C.lathe("%s_rivet%d_%d" % (name, s, kk), [(0, 0), (0.004, 0), (0.003, 0.0025), (0, 0.003)], 10, st)
            rv.rotation_euler = (math.radians(90), 0, 0)
            rv.location = (x0 + (kk - 0.5) * 0.014, y0 - 0.003, z0 - 0.085)
            parts.append(rv)
    g = group(name, parts)
    g.rotation_euler = (math.radians(-4), 0, 0)
    return g


def crystal_prism_medallion(name="PrismMedallion", salt=371):
    """A round silver medallion about 4.6 cm across with a small faceted
    rock crystal set in a raised bezel at its centre, held by four claws;
    a ring of beading round the bezel and a plain raised rim. The crystal
    is small and faceted so it throws hard glints. A loop at the top runs
    onto a fine silver chain lying in a loose loop. Lies face up, loop
    toward +Y."""
    ag = C.M("silver", tarnish=0.35)
    cry = C.M("crystal")
    R, T = 0.023, 0.0028
    parts = []
    disc = C.lathe(name + "_disc", [(0, 0), (R * 0.98, 0), (R, T * 0.4), (R, T * 0.8), (R * 0.97, T * 1.15), (R * 0.90, T * 1.15),
                                    (R * 0.88, T), (0, T)], 96, ag, True)
    parts.append(disc)
    for k in range(28):
        a = k / 28 * 2 * math.pi
        b = C.lathe("%s_bead%d" % (name, k), [(0, 0), (0.0008, 0.0), (0.0009, 0.0006), (0, 0.0011)], 10, ag)
        b.location = (R * 0.62 * math.cos(a), R * 0.62 * math.sin(a), T)
        parts.append(b)
    # bezel cup
    br = 0.0068
    parts.append(C.lathe(name + "_bezel", [(0, 0), (br + 0.0012, 0), (br + 0.0010, 0.0028), (br, 0.0030), (br - 0.0004, 0.0018), (0, 0.0018)],
                         48, ag, True))
    parts[-1].location.z = T
    # the faceted stone: a brilliant-style cut with few, flat facets
    segs = 8
    gem = C.lathe(name + "_gem", [(0, 0), (br * 0.98, 0.0035), (br * 0.98, 0.0042), (br * 0.62, 0.0062), (0, 0.0066)],
                  segs, cry, smooth=False)
    gem.location.z = T + 0.0002
    gem.rotation_euler = (0, 0, math.radians(22.5))
    parts.append(gem)
    for k in range(4):
        a = k / 4 * 2 * math.pi + math.radians(45)
        cl = wire("%s_claw%d" % (name, k), [((br + 0.0008) * math.cos(a), (br + 0.0008) * math.sin(a), T + 0.0025),
                                             ((br + 0.0004) * math.cos(a), (br + 0.0004) * math.sin(a), T + 0.0045),
                                             ((br - 0.0012) * math.cos(a), (br - 0.0012) * math.sin(a), T + 0.0058)], 0.0007, ag)
        parts.append(cl)
    # loop and fine chain
    lp = wire(name + "_loop", [(0.0035 * math.cos(t), R + 0.0035 + 0.0035 * math.sin(t), T * 0.5) for t in
                               [j / 16 * 2 * math.pi for j in range(16)]], 0.0009, ag, cyclic=True)
    parts.append(lp)
    path = catmull([Vector(p) for p in ((0, R + 0.007, 0.001), (0.02, R + 0.03, 0.0008), (0.05, R + 0.03, 0.0008),
                                         (0.065, R + 0.0, 0.0008), (0.055, -0.03, 0.0008), (0.025, -0.045, 0.0008),
                                         (-0.015, -0.04, 0.0008), (-0.04, -0.015, 0.0008), (-0.045, 0.02, 0.0008),
                                         (-0.025, R + 0.02, 0.0008), (0, R + 0.007, 0.001))], 12)
    # resample into ~2.4 mm links, alternately flat and on edge
    acc, links, last = 0.0, [], path[0]
    pts = [path[0]]
    for p in path[1:]:
        acc += (p - last).length
        last = p
        if acc >= 0.0024:
            pts.append(p)
            acc = 0.0
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        c = (a + b) / 2
        d = (b - a).normalized()
        side = Vector((-d.y, d.x, 0))
        up = Vector((0, 0, 1)) if k % 2 == 0 else side
        crossv = side if k % 2 == 0 else Vector((0, 0, 1))
        ring = [c + d * 0.0016 * math.cos(t) + crossv * 0.0008 * math.sin(t) for t in [j / 10 * 2 * math.pi for j in range(10)]]
        ring = [(q.x, q.y, max(0.0004, q.z) + 0.0004) for q in ring]
        parts.append(wire("%s_link%d" % (name, k), ring, 0.00028, ag, cyclic=True, res=2))
    return group(name, parts)
