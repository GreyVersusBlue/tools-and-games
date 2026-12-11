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
            marks.append(strip("%s_m%d_%d" % (name, row, len(marks)), pts, r.uniform(0.0012, 0.0022), 0.0001, ch,
                               up=(0, 0, 1)))
            x += ln + r.uniform(0.002, 0.006)
    # one broad smudge where a thumb dragged
    sm = strip(name + "_smudge", [(-0.02, -0.01, 0.0011), (0.0, -0.004, 0.0011), (0.02, 0.006, 0.0011)], 0.012,
               0.0001, C.M("soft_ink", colour=(0.08, 0.075, 0.07), opacity=0.25), up=(0, 0, 1))
    return group(name, [sh, sm] + marks)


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
