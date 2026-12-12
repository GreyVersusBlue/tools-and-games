"""Props first needed in batch 5 (S-G1..S-H4): apple core, wheat sheaf and
stook, archery butt, longbow, quiver, bandage roll, boot prints, tied cord,
unlit lantern, bare tree, flakes (petals, chaff)."""
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C
import kit_dressing as KD
import kit_props as KP
import sc


def apple_core(name="AppleCore", salt=0):
    """A bruised apple eaten down to the core: skin left at crown and base,
    browned flesh between with bite scallops, stalk on top. 7 cm tall,
    standing on z = 0."""
    rng = np.random.default_rng(salt)
    S, T = 96, 70
    V = np.zeros((T, S, 3))
    th = np.arange(S) / S * 2 * np.pi
    for j in range(T):
        u = j / (T - 1) * math.pi
        z = 0.035 - 0.035 * math.cos(u)
        r = 0.036 * math.sin(u) ** 0.8 * (1.04 - 0.1 * math.cos(u))
        eat = math.exp(-((z - 0.034) / 0.0165) ** 4)
        bite = 0.020 + 0.0022 * np.abs(np.sin(th * 3.5 + (z * 190 // 3) * 1.3)) + 0.0012 * np.sin(th * 2 + 1)
        rr = r * (1 - eat) + np.minimum(r, r - bite + 0.004 * np.sin(th + 1)) * eat
        V[j] = np.stack([rr * np.cos(th), rr * np.sin(th), np.full(S, z)], -1)
    V[..., :2] += rng.normal(0, 0.00018, V[..., :2].shape)
    V[-1], V[0] = V[-1] - [0, 0, 0.005], V[0] + [0, 0, 0.004]
    q = [(j * S + i, j * S + (i + 1) % S, (j + 1) * S + (i + 1) % S, (j + 1) * S + i) for j in range(T - 1) for i in range(S)]
    flesh, skin = C.M("bread", colour=(0.62, 0.40, 0.15)), C.M("glazed", colour=(0.16, 0.030, 0.010)).copy()
    next(n for n in skin.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Roughness"].default_value = 0.42
    z = V[..., 2]
    edge = 0.0035 * np.sin(th * 3 + 0.6) + 0.002 * np.sin(th * 8)
    isk = (z > 0.0525 + edge) | (z < 0.0155 + edge)
    fs = [f for f in q if isk[f[0] // S, f[0] % S]]
    ff = [f for f in q if not isk[f[0] // S, f[0] % S]]
    a = sc.mesh_np(name + "_skin", V.reshape(-1, 3), np.array(fs), skin)
    b = sc.mesh_np(name + "_flesh", V.reshape(-1, 3), np.array(ff), flesh)
    st = KP.wire(name + "_stalk", [(0, 0, 0.060), (0.001, 0, 0.074), (0.006, 0.002, 0.086)], 0.0011, C.M("bark"), taper=[1.0, 0.9, 1.5])
    pips = [C.lathe("%s_pip%d" % (name, k), [(0, -0.004), (0.0016, -0.001), (0.0012, 0.002), (0, 0.0035)], 10, C.M("glazed", colour=(0.05, 0.02, 0.008)), True) for k in range(2)]
    for k, p in enumerate(pips):
        p.location = (0.0155 * math.cos(-1.5 + k * 0.5), 0.0155 * math.sin(-1.5 + k * 0.5), 0.034 + 0.004 * k)
    return KP.group(name, [a, b, st] + pips)


_SHEAF = {}


def sheaf(name, loc, rz=0.0, lean=0.0, scale=1.0, kind=0):
    """A bound sheaf of cut wheat, ears up. Shared mesh, so a field of them
    is cheap."""
    kind %= 3
    if kind not in _SHEAF:
        r = np.random.default_rng(900 + kind)
        st, er = [], []
        for _ in range(620):
            a, q = r.uniform(0, 6.283), math.sqrt(r.uniform(0, 1))
            d = np.array([math.cos(a), math.sin(a)])
            tw = np.array([math.cos(a + 0.5), math.sin(a + 0.5)])
            h = r.uniform(0.92, 1.10)
            pts = [(*(d * q * 0.17), r.uniform(0, 0.03)), (*(d * q * 0.085), 0.36), (*(d * q * 0.080), 0.46), (*(tw * q * 0.15), 0.74), (*(tw * q * 0.23), h)]
            st.append(pts)
            e = np.array(pts[-1])
            g = np.array([*(tw * 0.35), 0.75 - 0.5 * q])
            er.append([tuple(e), tuple(e + g * 0.045), tuple(e + g * 0.085)])
        _SHEAF[kind] = (KD.strands("SheafStalks%d" % kind, st, 0.0021, C.M("straw", colour=(0.56, 0.40, 0.16))),
                        KD.strands("SheafEars%d" % kind, er, 0.0062, C.M("straw", colour=(0.50, 0.33, 0.11)), radius_tip=0.002),
                        KP.rope("SheafTie%d" % kind, [(0.088 * math.cos(t), 0.088 * math.sin(t), 0.41 + 0.004 * math.sin(3 * t)) for t in np.linspace(0, 6.6, 22)], 0.009, mat="rope"))
        for o in _SHEAF[kind]:
            o.hide_render = True
    parts = []
    for o in _SHEAF[kind]:
        c = bpy.data.objects.new(name + "_" + o.name, o.data)
        C.link(c)
        parts.append(c)
    g = KP.group(name, parts)
    g.location, g.rotation_euler, g.scale = loc, (lean, 0, rz), (scale,) * 3
    return g


def stook(name, loc, salt=0, scale=1.1):
    """Six sheaves stood leaning together to dry."""
    x, y, z = loc
    for k in range(6):
        a = k * math.pi / 3 + salt
        sheaf("%s_%d" % (name, k), (x + 0.36 * math.cos(a), y + 0.36 * math.sin(a), z), a - math.pi / 2, math.radians(-14) * -1, scale, k + salt)


def butt(name="Butt", R=0.60):
    """A round archery butt of coiled straw rope on an A-frame, face -Y,
    centre 1.15 m up, weathered and losing straw. No rings, no marks."""
    straw = C.M("straw", colour=(0.40, 0.30, 0.15))
    turns = 8
    pts = []
    for i in range(turns * 40):
        t = i / 40
        r = 0.03 + (R - 0.04) * t / turns
        pts.append((r * math.cos(t * 6.283), -0.006 * math.sin(t * 5), 1.15 + r * math.sin(t * 6.283)))
    parts = [KP.rope(name + "_coil", pts, 0.044, mat="rope", strands=3, twist=1.2)]
    core = C.lathe(name + "_back", [(0, -0.05), (R - 0.04, -0.05), (R - 0.02, 0), (R - 0.04, 0.05), (0, 0.05)], 64, straw, True)
    core.rotation_euler = (math.radians(90), 0, 0)
    core.location = (0, 0.11, 0)
    parts.append(core)
    rng = np.random.default_rng(3)
    hair = []
    for _ in range(1100):
        a, q = rng.uniform(0, 6.283), math.sqrt(rng.uniform(0.02, 1)) * R
        p = np.array([q * math.cos(a), -0.040, q * math.sin(a)])
        d = np.array([-math.sin(a), 0.0, math.cos(a)]) * rng.choice((-1, 1)) + rng.normal(0, 0.35, 3) + [0, -0.3, 0]
        hair.append([tuple(p), tuple(p + d * 0.03), tuple(p + d * rng.uniform(0.04, 0.085) + [0, 0, -0.012])])
    parts.append(KD.strands(name + "_loose", hair, 0.0011, straw))
    for k in range(10):                                  # binding stitches
        a = k * 0.628 + 0.2
        parts.append(KP.wire("%s_st%d" % (name, k), [(0.1 * math.cos(a), -0.052, 0.1 * math.sin(a)), (R * math.cos(a), -0.050, R * math.sin(a)),
                                                    ((R + 0.02) * math.cos(a), 0.05, (R + 0.02) * math.sin(a))], 0.004, C.M("rope")))
    for p in parts[1:]:
        p.location.z += 1.15
    oak = C.M("oak", age="worn", scale=1.4)
    for s in (-1, 1):
        parts.append(KP.wire("%s_leg%d" % (name, s), [(s * 0.62, 0.02, -0.04), (s * 0.40, 0.14, 1.15), (s * 0.22, 0.20, 1.95)], 0.038, oak))
    parts.append(KP.wire(name + "_prop", [(0.0, 1.05, -0.04), (0, 0.22, 1.85)], 0.036, oak))
    parts.append(KP.wire(name + "_bar", [(-0.62, 0.08, 0.50), (0.62, 0.08, 0.50)], 0.034, oak))
    parts.append(KP.wire(name + "_top", [(-0.32, 0.19, 1.84), (0.32, 0.19, 1.84)], 0.030, oak))
    # cobweb between leg and target
    web = C.M("linen", colour=(0.75, 0.76, 0.78))
    hub = Vector((-0.50, 0.03, 0.62))
    ends = [hub + Vector((0.13 * math.cos(a), 0.02 * math.sin(a * 2), 0.13 * math.sin(a))) for a in np.linspace(0, 6.283, 10)[:-1]]
    for k, e in enumerate(ends):
        parts.append(KP.wire("%s_w%d" % (name, k), [tuple(hub), tuple(e)], 0.0006, web, res=1, bevel_res=0))
    for j in range(1, 7):
        ring = [tuple(hub.lerp(e, j / 6.5)) for e in ends]
        parts.append(KP.wire("%s_wr%d" % (name, j), ring, 0.0005, web, cyclic=True, smooth=False, res=1, bevel_res=0))
    return KP.group(name, parts)


def longbow(name="Bow", H=1.82):
    """An unstrung yew bow, foot at z = 0, almost straight, belly to -Y:
    heartwood with a paler back, horn nocks, a worn grip, the string looped
    loose from the upper nock."""
    n = 25
    pts = [(0.0, 0.035 * math.sin(math.pi * i / (n - 1)) - 0.02, H * i / (n - 1)) for i in range(n)]
    tp = [0.42 + 0.58 * math.sin(math.pi * i / (n - 1)) ** 0.7 for i in range(n)]
    yew = C.M("oak", age="new", scale=3.0)
    parts = [KP.wire(name + "_stave", pts, 0.0165, yew, taper=tp)]
    for s, z in ((0, 0.0), (1, H)):
        parts.append(KP.wire("%s_nock%d" % (name, s), [(0, -0.02, z - 0.03 + s * 0.01), (0, -0.02, z), (0, -0.032, z + 0.025 * (1 if s else -0.3))], 0.0085, C.M("horn"), taper=[1.0, 1.0, 0.4]))
    parts.append(KP.wire(name + "_grip", [(0, 0.0148, H * 0.47), (0, 0.015, H * 0.5), (0, 0.0148, H * 0.53)], 0.0188, C.M("worn_leather")))
    parts.append(KP.wire(name + "_string", [tuple(p) for p in KP.catmull([Vector(p) for p in ((0, -0.025, H - 0.02), (0.03, -0.035, H - 0.25), (0.015, -0.03, H * 0.62), (0.05, -0.03, H * 0.42), (0.03, -0.02, H * 0.30))], 6)], 0.0016, C.M("linen")))
    return KP.group(name, parts)


def quiver(name="Quiver"):
    """An empty leather quiver hanging by its strap from the origin."""
    lea = C.M("worn_leather")
    b = C.lathe(name + "_body", [(0, -0.72), (0.045, -0.72), (0.050, -0.70), (0.058, -0.40), (0.070, -0.12), (0.074, -0.11), (0.068, -0.11), (0.052, -0.40), (0, -0.60)], 40, lea, True, jitter=0.03, salt=4)
    b.scale = (1, 0.72, 1)
    KP_parts = [b]
    for z, r in ((-0.15, 0.070), (-0.66, 0.0525)):
        w = C.lathe("%s_band%d" % (name, int(-z * 100)), [(r, z), (r + 0.005, z + 0.004), (r + 0.005, z + 0.026), (r, z + 0.03)], 40, C.M("tack"), True)
        w.scale = (1, 0.72, 1)
        KP_parts.append(w)
    KP_parts.append(KP.strip(name + "_strap", KP.catmull([Vector(p) for p in ((-0.074, 0, -0.16), (-0.05, 0.0, -0.05), (0, 0, 0.0), (0.05, 0, -0.06), (0.074, 0, -0.16))], 6), 0.026, 0.004, lea, up=(0, 1, 0)))
    return KP.group(name, KP_parts)


def bandage(name="Bandage", R=0.030, W=0.062):
    """A roll of clean linen bandage lying on its side, axis X, its loose
    end running out along -Y, tied round with a narrow tape."""
    lin = C.M("linen", colour=(0.46, 0.44, 0.40))
    t = np.linspace(0, 9.2 * 2 * np.pi, 400)
    r = 0.004 + (R - 0.004) * t / t[-1]
    P = [Vector((0, rr * math.sin(a), R + rr * math.cos(a))) for rr, a in zip(r, t + math.pi - t[-1])]
    tail = [Vector((0.002 * math.sin(k), -0.018 * k, 0.0016 + 0.0035 * abs(math.sin(k * 1.1)))) for k in range(1, 6)]
    Q = P + tail
    rr_ = np.random.default_rng(6)
    V = [(s * W / 2 + (0.0012 * rr_.normal() if i % 3 == 0 else 0.0), p.y, p.z) for i, p in enumerate(Q) for s in (-1, -0.5, 0, 0.5, 1)]
    F = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(len(Q) - 1) for j in range(4)]
    body = C.mesh_object(name + "_roll", V, F, lin, True)
    C.add_mod(body, "SOLIDIFY", thickness=0.0008, offset=0.0)
    C.apply_all(body)
    tape = KP.wire(name + "_tape", [(0.010 + 0.002 * math.sin(a * 2), (R + 0.0015) * math.sin(a), R + (R + 0.0015) * math.cos(a)) for a in np.linspace(0, 6.283, 40)[:-1]], 0.0016, C.M("rope"), cyclic=True)
    ends = [KP.wire("%s_e%d" % (name, s), [(0.01, 0, 2 * R + 0.001), (0.01 + s * 0.018, -0.006, 2 * R + 0.008), (0.01 + s * 0.036, -0.018, 2 * R - 0.004)], 0.0014, C.M("rope")) for s in (-1, 1)]
    return KP.group(name, [body, tape] + ends)


def glove(name, loc, rz=0.0, salt=0):
    """A worn leather work glove lying flat, empty."""
    lea = C.M("worn_leather", tint=(0.42, 0.25, 0.12))
    ob = []
    for k, (x0, y0, x1, y1, w) in enumerate(((0, 0, 0.11, 0, 0.046), (0.085, 0.034, 0.175, 0.052, 0.0145), (0.10, 0.013, 0.200, 0.018, 0.0145), (0.10, -0.010, 0.190, -0.016, 0.0140),
                                             (0.085, -0.030, 0.160, -0.046, 0.0125), (0.03, 0.036, 0.085, 0.088, 0.0150), (-0.09, 0, 0.02, 0, 0.050))):
        n = 7
        p = [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 0) for i in range(n + 1)]
        o = KP.wire("%s_%d" % (name, k), p, w, lea, taper=[0.9, 1, 1, 1, 1, 1, 0.95, 0.55 if 0 < k < 6 else 0.95])
        ob.append(o)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in ob:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ob[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    b = bpy.context.view_layer.objects.active
    b.scale.z = 0.42
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    C.add_mod(b, "REMESH", mode="VOXEL", voxel_size=0.003, use_smooth_shade=True)
    C.add_mod(b, "SMOOTH", factor=0.5, iterations=5)
    C.apply_all(b)
    KP.displace(b, 0.006, 0.03, salt=salt, levels=0)
    b.data.materials.clear()
    b.data.materials.append(lea)
    b.location, b.rotation_euler = loc, (0, 0, rz)
    return b


def boot_prints(name, path, mat=None, stride=0.62, salt=0, z=0.006, spread=0.10):
    """Plain turnshoe prints (sole and heel in one long oval) along a path
    of (x, y) points."""
    mat = mat or C.M("packed_earth", scale=0.8, val=0.30)
    P = [Vector((p[0], p[1])) for p in path]
    d, k, r = 0.0, 0, C.rng(salt)
    V, F = [], []
    for a, b in zip(P, P[1:]):
        L = (b - a).length
        while d < L:
            t = (b - a).normalized()
            n = Vector((-t.y, t.x))
            c = a + t * d + n * spread * (1 if k % 2 else -1)
            q = r.uniform(-0.12, 0.12) + (0.15 if k % 2 else -0.15)
            o = len(V)
            for i in range(28):
                u = i / 28 * 2 * math.pi
                lx = 0.135 * math.cos(u)
                w = 0.046 * (1.0 + 0.20 * math.cos(u) - 0.30 * math.exp(-((lx + 0.02) / 0.04) ** 2))
                ly = w * math.sin(u)
                x, y = lx * math.cos(q) - ly * math.sin(q), lx * math.sin(q) + ly * math.cos(q)
                w2 = c + t * x + n * y
                V.append((w2.x, w2.y, z))
            F.append(tuple(range(o, o + 28)))
            d += stride * r.uniform(0.9, 1.1)
            k += 1
        d -= L
    return C.mesh_object(name, V, F, mat)


def unlit(ln):
    """Put out a signal lantern: no glow in the horn, no lamp."""
    for o in [ln] + list(ln.children_recursive):
        if o.type == "MESH":
            for i, m in enumerate(o.data.materials):
                if m and m.node_tree and any(n.type == "EMISSION" for n in m.node_tree.nodes):
                    o.data.materials[i] = C.M("bone")
        if o.type == "LIGHT":
            o.hide_render = True
    return ln


def bare_tree(name, loc, h=9.0, salt=0):
    """A leafless tree: trunk and five orders of forking branches."""
    r = C.rng(salt)
    segs = []

    def grow(p, d, L, R, n):
        pts, rad = [p], [R]
        q = p
        for i in range(5):
            d = (d + Vector((r.uniform(-0.16, 0.16), r.uniform(-0.16, 0.16), r.uniform(-0.02, 0.10)))).normalized()
            q = q + d * L / 5
            pts.append(q)
            rad.append(R * (1 - 0.35 * (i + 1) / 5))
            if n and i >= 1 and r.uniform(0, 1) < 0.75:
                a = r.uniform(0, 6.283)
                s = (d * 0.7 + Vector((math.cos(a), math.sin(a), 0.25)) * 0.75).normalized()
                grow(q, s, L * r.uniform(0.50, 0.72), rad[-1] * 0.55, n - 1)
        segs.append((pts, rad))
        if n:
            for _ in range(2):
                a = r.uniform(0, 6.283)
                grow(q, (d + Vector((math.cos(a), math.sin(a), 0.1)) * 0.5).normalized(), L * 0.68, rad[-1] * 0.75, n - 1)
    grow(Vector((0, 0, -0.1)), Vector((0.05, 0, 1)), h * 0.36, h * 0.024, 5)
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = "3D", 1.0, 2, 1
    for pts, rad in segs:
        sp = cu.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for pt, p, q in zip(sp.points, pts, rad):
            pt.co, pt.radius = (*p, 1), q
    cu.materials.append(C.M("bark"))
    ob = bpy.data.objects.new(name, cu)
    C.link(ob)
    ob.location = loc
    return ob


def flakes(name, pts, size, colour, salt=0):
    """Small curled flakes (petals, chaff) at pts, an (n, 3) array."""
    r = np.random.default_rng(salt)
    pts = np.asarray(pts, float)
    n = len(pts)
    a, s = r.uniform(0, 6.283, n), size * r.uniform(0.6, 1.3, n)
    k = np.arange(8) / 8 * 6.283
    V = np.zeros((n, 9, 3))
    V[:, 0] = pts
    for i, t in enumerate(k):
        lx, ly = s * np.cos(t), 0.72 * s * np.sin(t)
        V[:, i + 1] = np.stack([pts[:, 0] + lx * np.cos(a) - ly * np.sin(a), pts[:, 1] + lx * np.sin(a) + ly * np.cos(a), pts[:, 2] + s * 0.35 * np.cos(t) ** 2], -1)
    f = np.array([(0, i + 1, (i + 1) % 8 + 1) for i in range(8)])
    F = (f[None] + (np.arange(n) * 9)[:, None, None]).reshape(-1, 3)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.reshape(-1, 3).tolist(), [], F.tolist())
    me.materials.append(C.M("linen", colour=colour))
    ob = bpy.data.objects.new(name, me)
    C.link(ob)
    return ob


_FERN = {}


def fern(name, loc, rz=0.0, scale=1.0, kind=0):
    """A wood fern modelled frond by frond: arching stems with paired,
    tapering, toothed leaflets. Shared mesh. About 1 m across at scale 1."""
    kind %= 4
    if kind not in _FERN:
        r = np.random.default_rng(700 + kind)
        V, F = [], []
        for f in range(9 + kind):
            az = f * 2.399 + r.uniform(-0.2, 0.2)
            L, up = r.uniform(0.42, 0.62), r.uniform(0.75, 1.25)
            out, side = np.array([math.cos(az), math.sin(az), 0]), np.array([-math.sin(az), math.cos(az), 0])
            N = 30
            tw = r.uniform(-0.25, 0.25)
            for i in range(N):
                t = (i + 1) / N
                el = up * (1 - 1.35 * t)
                c = out * L * (t * 0.92) * math.cos(up * 0.35) + np.array([0, 0, L * (up * t - 0.72 * up * t * t)])
                tan = out * math.cos(el) + np.array([0, 0, math.sin(el)])
                nrm = np.cross(tan, side)
                w = 0.17 * L / 0.5 * math.sin(math.pi * min(1, 0.12 + 0.88 * t) ** 0.75) ** 0.9 * (1 - 0.1 * t)
                h = L / N * 0.62
                for s in (-1, 1):
                    d = side * s * math.cos(tw) + tan * 0.35 - nrm * 0.0 + np.array([0, 0, -0.22])
                    d = d / np.linalg.norm(d)
                    o = len(V)
                    K = 7
                    for k in range(K + 1):
                        u = k / K
                        ww = h * (1 - u) ** 0.6 * (1.0 if k % 2 == 0 else 0.62)
                        p = c + d * w * u + np.array([0, 0, -0.25 * w * u * u])
                        V += [p + tan * ww, p + nrm * 0.003 * (1 - u), p - tan * ww]
                    for k in range(K):
                        a = o + k * 3
                        F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
                o = len(V)
                V += [c - side * 0.0022, c + side * 0.0022, c - tan * L / N - side * 0.0026, c - tan * L / N + side * 0.0026]
                F.append((o, o + 1, o + 3, o + 2))
        ob = sc.mesh_np("FernSrc%d" % kind, np.array(V), np.array(F), C.M("foliage", colour=((0.07, 0.13, 0.035), (0.10, 0.14, 0.04), (0.06, 0.12, 0.04), (0.17, 0.13, 0.05))[kind]))
        ob.hide_render = True
        _FERN[kind] = ob
    e = bpy.data.objects.new(name, _FERN[kind].data)
    C.link(e)
    e.location, e.rotation_euler, e.scale = loc, (0, 0, rz), (scale,) * 3
    return e


def half_loaf(name, R=0.11, H=0.10, salt=0):
    """A round loaf torn in half: crust on the outside, ragged pale crumb
    on the torn face (toward -Y)."""
    ob = KP.loaf(name, R=R, H=H, salt=salt, slash=True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, -0.01, 0), plane_no=(0.12, -1, 0.1), clear_outer=True)
    ed = [e for e in g["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
    fl = bmesh.ops.contextual_create(bm, geom=ed)["faces"]
    for f in fl:
        f.material_index = 1
    bm.to_mesh(ob.data)
    bm.free()
    C.add_mod(ob, "REMESH", mode="VOXEL", voxel_size=0.0022, use_smooth_shade=True)
    C.apply_all(ob)
    me = ob.data
    me.materials.append(C.M("bread", colour=(0.42, 0.27, 0.12)))
    r = np.random.default_rng(salt)
    n = len(me.vertices)
    co = np.zeros(n * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    pn = np.array([0.12, -1, 0.1]) / np.linalg.norm([0.12, -1, 0.1])
    d = (co - [0, -0.01, 0]) @ pn
    torn = d > -0.0035
    x, z = co[:, 0], co[:, 2]
    bump = 0.0045 * np.sin(x * 47 + 2 * np.sin(z * 60)) * np.sin(z * 71 + 1.3) + 0.0025 * np.sin(x * 190 + z * 120) * np.sin(z * 210 - x * 90) + r.normal(0, 0.0007, n)
    co[torn] += pn * bump[torn][:, None]
    me.vertices.foreach_set("co", co.ravel())
    vi = np.zeros(len(me.loops), int)
    me.loops.foreach_get("vertex_index", vi)
    st = np.zeros(len(me.polygons), int)
    me.polygons.foreach_get("loop_start", st)
    me.polygons.foreach_set("material_index", torn[vi[st]].astype(np.int32))
    me.update()
    return ob
