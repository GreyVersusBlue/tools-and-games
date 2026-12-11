"""Figures kit: one cloaked figure and one horse, low detail, to be seen
only far off, from behind, or against the light.

No face geometry is modelled on anything, ever: the figure's head is a hood,
the horse's head is a plain mass with no eyes, nostrils or mouth.

`guard(ob, cam)` refuses (raises) if a figure would stand taller than 8% of
the frame height (ART.md 2.1). place() calls it; every scene that puts a
figure in must go through place() or call guard() itself. A scene may pass
a smaller limit (the title uses 5%).

"""
import math

import bpy
import bmesh
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

import common as C

MAX_FRAC = 0.08


def _skin(name, nodes, edges, mat=None, levels=2):
    """nodes: list of ((x, y, z), radius). edges: list of (i, j).
    Builds a skin-modifier body, subdivides, applies, returns the object.
    Units: shoulder height = 1.0; scale afterwards."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([n[0] for n in nodes], edges, [])
    ob = bpy.data.objects.new(name, me)
    C.link(ob)
    sk = ob.modifiers.new("Skin", "SKIN")
    sk.use_smooth_shade = True
    sk.branch_smoothing = 0.6
    for i, (co, r) in enumerate(nodes):
        sv = me.skin_vertices[0].data[i]
        sv.radius = (r, r) if isinstance(r, (int, float)) else r
    me.skin_vertices[0].data[0].use_root = True
    C.subsurf(ob, levels)
    C.apply_all(ob)
    ob.data.shade_smooth()
    if mat:
        ob.data.materials.append(mat if isinstance(mat, bpy.types.Material) else C.M(mat))
    return ob


def _salt(name):
    """A stable salt from a name (Python's hash() changes every run)."""
    return sum((i + 1) * ord(ch) for i, ch in enumerate(name)) % 9973


def cloaked_figure(name="Figure", mat=None, height=1.7, pose="stand", head="hood", helmet=False):
    """A person in a long cloak, seen far off, from behind or against the
    light. No face is modelled: the head is a hood or a wrapped turban.
    The cloak hangs from the shoulders in vertical folds that deepen toward
    an uneven hem, the body leans a little, the shoulders are broad and
    sloped, an arm under the cloth makes a bulge at one side.
    pose = 'stand' or 'sit' (cross-legged, wrapped, leaning in)."""
    r = C.rng(_salt(name))
    mat = mat or C.M("wool", colour=(0.18, 0.15, 0.12))
    if pose == "sit":
        prof = [(0.0, 0.0), (0.36, 0.0), (0.40, 0.06), (0.36, 0.14), (0.26, 0.20), (0.20, 0.32),
                (0.19, 0.48), (0.22, 0.56), (0.20, 0.60), (0.12, 0.63), (0.0, 0.64)]
        H = 0.64
    else:
        prof = [(0.0, 0.0), (0.27, 0.0), (0.26, 0.04), (0.24, 0.20), (0.205, 0.45), (0.185, 0.62),
                (0.19, 0.74), (0.225, 0.80), (0.235, 0.825), (0.20, 0.855), (0.09, 0.875), (0.0, 0.88)]
        H = 0.88
    k = height / (H + (0.20 if pose == "stand" else 0.16) * 1.0)
    XY = 0.62 if pose == "stand" else 0.78     # real proportions: a person is narrow for their height
    seg = 40
    verts, faces = [], []
    n = len(prof)
    ph = r.uniform(0, 6.28)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for (rad, z) in prof:
            t = 1 - z / H                                   # 1 at the hem, 0 at the shoulders
            fold = (0.022 * math.sin(a * 9 + ph + z * 2.0) + 0.012 * math.sin(a * 17 + ph * 2)) * t ** 0.8
            hem = 0.025 * math.sin(a * 5 + ph) if z < 0.02 else 0.0
            rr = (rad + fold * (1 if z > 0.01 else 0)) if rad > 0 else 0.0
            # an arm under the cloth at the right side, a little forward
            arm = 0.035 * math.exp(-((a - 0.4) ** 2) / 0.1) * math.exp(-((z - 0.55) ** 2) / 0.03) if pose == "stand" else 0
            rr += arm
            x = rr * math.cos(a)
            y = rr * math.sin(a) * 0.72                     # flatter front to back
            lean = 0.04 * (z / H) ** 2
            verts.append((x * k * XY, (y * XY + lean) * k, (z + hem) * k))
    for i in range(seg):
        j = (i + 1) % seg
        for q in range(n - 1):
            faces.append((i * n + q, j * n + q, j * n + q + 1, i * n + q + 1))
    body = C.mesh_object(name, verts, faces, mat, True)
    C.subsurf(body, 1)
    # the head: a hood falling onto the shoulders, or a wrapped turban
    hz = H * k
    if head == "turban":
        hp = [(0.0, 0.0), (0.085, 0.0), (0.10, 0.04), (0.115, 0.09), (0.11, 0.13), (0.08, 0.17), (0.0, 0.18)]
    else:
        hp = [(0.0, -0.03), (0.12, -0.03), (0.115, 0.05), (0.105, 0.12), (0.085, 0.18), (0.045, 0.215), (0.0, 0.22)]
    hd = C.lathe(name + "_head", [(rr * k * 0.68, z * k * 0.82) for rr, z in hp], 24, mat, True)
    hd.location = (0, 0.03 * k, hz - 0.01 * k)
    hd.rotation_euler = (math.radians(-12 if pose == "sit" else -6), 0, 0)
    hd.scale = (1.0, 0.92, 1.0)
    hd.parent = body
    if head == "turban":
        for w in range(3):
            q = k * 0.68
            tr = C.lathe(name + "_wrap%d" % w, [(0.10 * q, 0.0), (0.122 * q, 0.012 * q), (0.10 * q, 0.024 * q),
                                                 (0.09 * q, 0.012 * q), (0.10 * q, 0.0)], 20, mat, True)
            tr.location = (0, 0.03 * k, hz + (0.03 + w * 0.028) * k)
            tr.rotation_euler = (math.radians(-6 + w * 6), math.radians(w * 4 - 4), 0)
            tr.parent = body
    if helmet:
        # a plain steel cap (a simple helm, no visor, no crest) over the hood
        q = k * 0.68
        hm = C.lathe(name + "_helm", [(0.0, 0.0), (0.125 * q, 0.0), (0.13 * q, 0.012 * q), (0.12 * q, 0.07 * q),
                                       (0.09 * q, 0.13 * q), (0.04 * q, 0.165 * q), (0.0, 0.172 * q)], 24,
                     C.M("steel", kind="polished"), True)
        hm.location = (0, 0.03 * k, hz + 0.06 * k)
        hm.parent = body
    body["figure"] = True
    return body


def frame_fraction(ob, cam):
    """Height of the object's bounding box in the frame, as a fraction of
    the frame height."""
    s = bpy.context.scene
    bpy.context.view_layer.update()
    ys = []
    for c in ob.bound_box:
        p = ob.matrix_world @ Vector(c)
        ys.append(world_to_camera_view(s, cam, p).y)
    return max(ys) - min(ys)


def guard(ob, cam, max_frac=MAX_FRAC):
    if ob.get("carved"):
        return 0.0
    f = frame_fraction(ob, cam)
    if f > max_frac:
        raise RuntimeError("kit_figures guard: %s would be %.1f%% of the frame height (limit %.0f%%). "
                           "Move it further off." % (ob.name, f * 100, max_frac * 100))
    return f


def place(ob, loc, rot_z, cam, max_frac=MAX_FRAC):
    ob.location = Vector(loc)
    ob.rotation_euler = (0, 0, rot_z)
    guard(ob, cam, max_frac)
    return ob


def horse(name="Horse", coat="bay", height=1.6, head_down=0.0, mat=None, salt=7, hair=True):
    """A horse standing at rest, facing +X, height = withers height in
    metres. Built for distant shapes and backlit silhouettes, never close
    portraits: true proportions (deep chest, sloping croup, arched neck,
    a wedge of a head), legs in a natural standing stance (near fore a
    little forward, off hind resting on the toe), and real hair for the
    mane, forelock and tail so a back light rims them. head_down 0..1
    lowers the neck toward grazing."""
    mat = mat or C.M("horse", coat=coat)
    r = C.rng(salt)
    N, E = [], []
    pivot = Vector((0.50, 0.0, 0.90))
    ang = -math.radians(55.0) * head_down

    def fwd(co):
        """neck/head nodes swing down about the base of the neck"""
        v = Vector(co) - pivot
        c, s = math.cos(ang), math.sin(ang)
        return tuple(pivot + Vector((v.x * c - v.z * s, v.y, v.x * s + v.z * c)))

    def n(co, rr):
        N.append((co, rr))
        return len(N) - 1

    # body: units of withers height. (ry, rz) radii: deeper than wide
    buttock = n((-0.55, 0, 0.83), (0.13, 0.15))
    croup = n((-0.42, 0, 0.87), (0.19, 0.19))
    loin = n((-0.22, 0, 0.86), (0.20, 0.20))
    barrel = n((-0.02, 0, 0.79), (0.22, 0.25))
    girth = n((0.20, 0, 0.79), (0.20, 0.25))
    wither = n((0.34, 0, 0.86), (0.15, 0.20))
    breast = n((0.47, 0, 0.78), (0.13, 0.15))
    E += [(buttock, croup), (croup, loin), (loin, barrel), (barrel, girth), (girth, wither), (wither, breast)]
    # neck and head
    nk1 = n(fwd((0.55, 0, 0.97)), (0.12, 0.17))
    nk2 = n(fwd((0.67, 0, 1.08)), (0.095, 0.14))
    nk3 = n(fwd((0.78, 0, 1.18)), (0.075, 0.11))
    poll = n(fwd((0.86, 0, 1.25)), (0.06, 0.075))
    jaw = n(fwd((0.90, 0, 1.17)), (0.065, 0.09))
    face = n(fwd((0.98, 0, 1.06)), (0.048, 0.065))
    muz = n(fwd((1.05, 0, 0.97)), (0.048, 0.055))
    E += [(breast, nk1), (wither, nk1), (nk1, nk2), (nk2, nk3), (nk3, poll), (poll, jaw), (jaw, face), (face, muz)]
    for side in (-1, 1):
        ear = n(fwd((0.845, 0.035 * side, 1.35)), 0.014)
        E.append((poll, ear))
    # legs: (side y, x offset of the hoof, hoof lift) per leg
    for side in (-1, 1):
        fx = 0.05 if side < 0 else 0.0          # near fore (camera side -Y) stepped a little forward
        el = n((0.40, 0.10 * side, 0.58), (0.075, 0.08))
        fa = n((0.41, 0.10 * side, 0.45), 0.065)
        kn = n((0.42 + fx * 0.5, 0.10 * side, 0.31), 0.052)
        fl = n((0.43 + fx, 0.10 * side, 0.10), 0.034)
        pa = n((0.455 + fx, 0.10 * side, 0.045), 0.028)
        ho = n((0.47 + fx, 0.10 * side, 0.018), (0.042, 0.03))
        E += [(breast, el), (girth, el), (el, fa), (fa, kn), (kn, fl), (fl, pa), (pa, ho)]
        rest = side > 0                          # off hind rests on the toe
        th = n((-0.40, 0.12 * side, 0.68), (0.12, 0.14))
        ga = n((-0.47, 0.11 * side, 0.50), 0.08)
        hk = n((-0.53 + (0.04 if rest else 0.0), 0.10 * side, 0.36 + (0.03 if rest else 0.0)), 0.048)
        hf = n((-0.49 + (0.08 if rest else 0.0), 0.10 * side, 0.10 + (0.05 if rest else 0.0)), 0.034)
        hp = n((-0.465 + (0.11 if rest else 0.0), 0.10 * side, 0.045 + (0.03 if rest else 0.0)), 0.028)
        hh = n((-0.45 + (0.13 if rest else 0.0), 0.10 * side, 0.018 + (0.012 if rest else 0.0)), (0.04, 0.03))
        E += [(croup, th), (buttock, th), (th, ga), (ga, hk), (hk, hf), (hf, hp), (hp, hh)]
    tail_root = n((-0.60, 0, 0.90), 0.045)
    E.append((buttock, tail_root))
    ob = _skin(name, N, E, mat)
    parts = []
    if hair:
        import kit_dressing as KD
        hm = C.M("horsehair", coat=coat)
        paths = []
        # mane along the crest, falling to the off side
        crest = [fwd(p) for p in ((0.84, 0, 1.33), (0.78, 0, 1.29), (0.70, 0, 1.22), (0.61, 0, 1.14),
                                  (0.52, 0, 1.07), (0.42, 0, 1.03))]
        for k in range(900):
            t = r.random() * (len(crest) - 1)
            i = min(int(t), len(crest) - 2)
            f = t - i
            p = Vector(crest[i]).lerp(Vector(crest[i + 1]), f)
            p += Vector((r.uniform(-0.01, 0.01), r.uniform(-0.02, 0.02), r.uniform(-0.005, 0.01)))
            L = r.uniform(0.12, 0.24)
            sy = 1 if r.random() < 0.8 else -1
            pts = [p, p + Vector((-0.01, 0.03 * sy, 0.015)), p + Vector((-0.025, 0.06 * sy, -L * 0.35)),
                   p + Vector((-0.035 + r.uniform(-0.01, 0.01), 0.07 * sy, -L))]
            paths.append([tuple(q) for q in pts])
        # forelock between the ears
        fp = Vector(fwd((0.87, 0, 1.31)))
        for k in range(120):
            p = fp + Vector((r.uniform(-0.01, 0.01), r.uniform(-0.02, 0.02), 0))
            d = (Vector(fwd((0.95, 0, 1.20))) - Vector(fwd((0.87, 0, 1.31)))).normalized()
            L = r.uniform(0.08, 0.14)
            paths.append([tuple(p), tuple(p + d * L * 0.5 + Vector((0, 0, 0.01))), tuple(p + d * L)])
        # tail: out from the dock, then falling to the hocks
        root = Vector((-0.62, 0, 0.89))
        for k in range(700):
            p = root + Vector((r.uniform(-0.01, 0.01), r.uniform(-0.02, 0.02), r.uniform(-0.02, 0.02)))
            L = r.uniform(0.45, 0.6)
            sw = r.uniform(-0.05, 0.05)
            pts = [p, p + Vector((-0.06, sw * 0.3, -0.05)), p + Vector((-0.11, sw * 0.7, -0.18)),
                   p + Vector((-0.13, sw, -L * 0.7)), p + Vector((-0.12 + r.uniform(-0.02, 0.02), sw * 1.2, -L))]
            paths.append([tuple(q) for q in pts])
        hs = KD.strands(name + "_hair", paths, 0.0016, hm, radius_tip=0.0005)
        hs.parent = ob
        parts.append(hs)
    s = height / 1.0
    ob.scale = (s, s, s)
    ob["figure"] = True
    return ob
